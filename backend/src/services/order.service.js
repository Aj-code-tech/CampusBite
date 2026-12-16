
import pool from "../config/db.js";
import { sendToUser } from "../config/websocket.js";
import crypto from "crypto";

const LOW_STOCK_THRESHOLD = Number(
    process.env.LOW_STOCK_THRESHOLD || 5
);

// Helper: Create low-stock notifications for all admins
const createLowStockAlerts = async (
    client,
    menuItemId,
    itemName,
    remainingQuantity
) => {
    const result = await client.query(
        `INSERT INTO notifications
         (user_id, type, title, message, data)
         SELECT
            id,
            'LOW_STOCK',
            'Low Inventory Alert!',
            $1,
            $2
         FROM users
         WHERE role = 'ADMIN'
         RETURNING *`,
        [
            `${itemName} stock is running low. Only ${remainingQuantity} units remaining.`,
            JSON.stringify({
                menu_item_id: menuItemId,
                item_name: itemName,
                remaining_quantity: remainingQuantity,
                threshold: LOW_STOCK_THRESHOLD
            })
        ]
    );

    return result.rows;
};


// Helper: Broadcast notifications after successful commit
const broadcastLowStockAlerts = (notifications) => {
    for (const notification of notifications) {
        try {
            sendToUser(
                notification.user_id,
                "NOTIFICATION_CREATED",
                notification
            );
        } catch (error) {
            console.error(
                "Low-stock notification delivery failed:",
                error
            );
        }
    }
};


// 1. Create a new order with idempotency protection
export const createOrder = async (userId, idempotencyKey) => {
    const client = await pool.connect();

    let lowStockNotifications = [];

    try {
        await client.query("BEGIN");

        // Generate request fingerprint
        const requestHash = crypto
            .createHash("sha256")
            .update(`POST:/orders:${userId}`)
            .digest("hex");

        // Delete expired record for this key
        await client.query(
            `DELETE FROM idempotency_keys
             WHERE user_id = $1
               AND key = $2
               AND expires_at <= NOW()`,
            [userId, idempotencyKey]
        );

        // Register the idempotency key
        const keyResult = await client.query(
            `INSERT INTO idempotency_keys
             (user_id, key, request_hash, expires_at, status)
             VALUES (
                $1,
                $2,
                $3,
                NOW() + INTERVAL '24 hours',
                'PROCESSING'
             )
             ON CONFLICT (user_id, key) DO NOTHING
             RETURNING id`,
            [userId, idempotencyKey, requestHash]
        );

        // Existing idempotency key
        if (keyResult.rows.length === 0) {
            const existingResult = await client.query(
                `SELECT
                    request_hash,
                    response_body,
                    status
                 FROM idempotency_keys
                 WHERE user_id = $1
                   AND key = $2
                 FOR UPDATE`,
                [userId, idempotencyKey]
            );

            const existing = existingResult.rows[0];

            if (!existing) {
                throw new Error("IDEMPOTENCY_RECORD_NOT_FOUND");
            }

            // Same key cannot be reused for another request
            if (existing.request_hash !== requestHash) {
                throw new Error("IDEMPOTENCY_KEY_REUSED");
            }

            // Return previously created order
            if (
                existing.status === "COMPLETED" &&
                existing.response_body
            ) {
                const previousOrder = JSON.parse(
                    existing.response_body
                );

                await client.query("COMMIT");

                return previousOrder;
            }

            throw new Error("IDEMPOTENCY_REQUEST_IN_PROGRESS");
        }

        // Get user's cart and lock it
        const cartResult = await client.query(
            `SELECT id
             FROM carts
             WHERE user_id = $1
             FOR UPDATE`,
            [userId]
        );

        if (cartResult.rows.length === 0) {
            throw new Error("Cart not found");
        }

        const cartId = cartResult.rows[0].id;

        // Fetch cart items and current menu prices
        const cartItemsResult = await client.query(
            `SELECT
                ci.menu_item_id,
                ci.quantity,
                m.name,
                m.price,
                m.is_available
             FROM cart_items ci
             JOIN menu_items m ON m.id = ci.menu_item_id
             WHERE ci.cart_id = $1
             ORDER BY ci.menu_item_id
             FOR UPDATE OF ci`,
            [cartId]
        );

        const cartItems = cartItemsResult.rows;

        if (cartItems.length === 0) {
            throw new Error("Cart is empty");
        }

        // Validate menu availability
        for (const item of cartItems) {
            if (!item.is_available) {
                throw new Error(`${item.name} is unavailable`);
            }
        }

        // Calculate total using database prices
        const totalResult = await client.query(
            `SELECT COALESCE(
                SUM(m.price * ci.quantity), 0
             ) AS total_amount
             FROM cart_items ci
             JOIN menu_items m ON m.id = ci.menu_item_id
             WHERE ci.cart_id = $1`,
            [cartId]
        );

        const totalAmount = totalResult.rows[0].total_amount;

        // Create order
        const orderResult = await client.query(
            `INSERT INTO orders
             (user_id, status, total_amount)
             VALUES ($1, 'PENDING', $2)
             RETURNING *`,
            [userId, totalAmount]
        );

        const order = orderResult.rows[0];

        // Insert order items and reserve inventory
        for (const item of cartItems) {

            // Lock inventory row
            const stockResult = await client.query(
                `SELECT quantity
                 FROM inventory
                 WHERE menu_item_id = $1
                 FOR UPDATE`,
                [item.menu_item_id]
            );

            if (stockResult.rows.length === 0) {
                throw new Error(
                    `Inventory not found for ${item.name}`
                );
            }

            const availableStock = stockResult.rows[0].quantity;

            if (availableStock < item.quantity) {
                throw new Error(
                    `Insufficient stock for ${item.name}`
                );
            }

            // Save order item with price snapshot
            await client.query(
                `INSERT INTO order_items
                 (order_id, menu_item_id, quantity, unit_price)
                 VALUES ($1, $2, $3, $4)`,
                [
                    order.id,
                    item.menu_item_id,
                    item.quantity,
                    item.price
                ]
            );

            // Calculate remaining stock
            const remainingQuantity = availableStock - item.quantity;

            // Deduct inventory
            await client.query(
                `UPDATE inventory
                 SET quantity = $1,
                     updated_at = NOW()
                 WHERE menu_item_id = $2`,
                [remainingQuantity, item.menu_item_id]
            );

            // Create inventory reservation
            await client.query(
                `INSERT INTO inventory_reservations
                 (order_id, menu_item_id, quantity, status, expires_at)
                 VALUES ($1, $2, $3, 'ACTIVE',
                         NOW() + INTERVAL '10 minutes')`,
                [order.id, item.menu_item_id, item.quantity]
            );

            // Check whether stock crossed low-stock threshold
            if (
                availableStock > LOW_STOCK_THRESHOLD &&
                remainingQuantity <= LOW_STOCK_THRESHOLD
            ) {
                const alerts = await createLowStockAlerts(
                    client,
                    item.menu_item_id,
                    item.name,
                    remainingQuantity
                );

                lowStockNotifications.push(...alerts);
            }
        }

        // Clear cart after successful order creation
        await client.query(
            `DELETE FROM cart_items
             WHERE cart_id = $1`,
            [cartId]
        );

        // Save completed response against idempotency key
        await client.query(
            `UPDATE idempotency_keys
             SET status = 'COMPLETED',
                 response_status = 201,
                 response_body = $1
             WHERE user_id = $2
               AND key = $3`,
            [
                JSON.stringify(order),
                userId,
                idempotencyKey
            ]
        );

        // Commit order and idempotency record together
        await client.query("COMMIT");

        // Broadcast alerts only after successful commit
        broadcastLowStockAlerts(lowStockNotifications);

        return order;

    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            console.error("Rollback failed:", rollbackError);
        }

        throw error;

    } finally {
        client.release();
    }
};


// 2. Get all orders belonging to a user WITH THEIR ITEMS
export const getUserOrders = async (userId) => {

    const result = await pool.query(
        `SELECT
            o.*,

            COALESCE(
                (
                    SELECT json_agg(
                        json_build_object(
                            'menu_item_id', oi.menu_item_id,
                            'name', m.name,
                            'quantity', oi.quantity,
                            'unit_price', oi.unit_price,
                            'subtotal', oi.unit_price * oi.quantity
                        )
                    )
                    FROM order_items oi
                    LEFT JOIN menu_items m
                        ON m.id = oi.menu_item_id
                    WHERE oi.order_id = o.id
                ),
                '[]'::json
            ) AS items,

            (
                SELECT COUNT(*)
                FROM order_items oi
                WHERE oi.order_id = o.id
            ) AS item_count

         FROM orders o
         WHERE o.user_id = $1
         ORDER BY o.created_at DESC`,
        [userId]
    );

    return result.rows;
};


// 3. Get a specific order WITH ITS ITEMS
export const getOrderById = async (orderId, userId) => {

    const result = await pool.query(
        `SELECT
            o.*,

            COALESCE(
                (
                    SELECT json_agg(
                        json_build_object(
                            'menu_item_id', oi.menu_item_id,
                            'name', m.name,
                            'quantity', oi.quantity,
                            'unit_price', oi.unit_price,
                            'subtotal', oi.unit_price * oi.quantity
                        )
                    )
                    FROM order_items oi
                    LEFT JOIN menu_items m
                        ON m.id = oi.menu_item_id
                    WHERE oi.order_id = o.id
                ),
                '[]'::json
            ) AS items,

            (
                SELECT COUNT(*)
                FROM order_items oi
                WHERE oi.order_id = o.id
            ) AS item_count

         FROM orders o
         WHERE o.id = $1 AND o.user_id = $2`,
        [orderId, userId]
    );

    return result.rows[0] || null;
};


// 4. Get all active orders for admin, including their items
export const getAllOrdersForAdmin = async () => {
    const result = await pool.query(
        `SELECT
            o.*,

            COALESCE(
                (
                    SELECT json_agg(
                        json_build_object(
                            'menu_item_id', oi.menu_item_id,
                            'name', m.name,
                            'quantity', oi.quantity,
                            'unit_price', oi.unit_price,
                            'subtotal', oi.unit_price * oi.quantity
                        )
                    )
                    FROM order_items oi
                    LEFT JOIN menu_items m
                        ON m.id = oi.menu_item_id
                    WHERE oi.order_id = o.id
                ),
                '[]'::json
            ) AS items,

            (
                SELECT COUNT(*)
                FROM order_items oi
                WHERE oi.order_id = o.id
            ) AS item_count

         FROM orders o
         WHERE o.status != 'CANCELLED'
         ORDER BY o.created_at DESC`
    );

    return result.rows;
};


// 5. Update order status and notify customer
export const updateOrderStatus = async (orderId, newStatus) => {

    const allowedTransitions = {
        CONFIRMED: "PREPARING",
        PREPARING: "READY",
        READY: "COMPLETED"
    };

    const notificationMessages = {
        PREPARING: {
            title: "Order Being Prepared",
            message: "Your order is now being prepared."
        },
        READY: {
            title: "Order Ready!",
            message: "Your order is ready for pickup."
        },
        COMPLETED: {
            title: "Order Completed",
            message: "Your order has been completed. Enjoy your meal!"
        }
    };

    const client = await pool.connect();

    let notification = null;
    let updatedOrder;

    try {
        await client.query("BEGIN");

        // Lock order and retrieve its owner
        const orderResult = await client.query(
            `SELECT id, user_id, status
             FROM orders
             WHERE id = $1
             FOR UPDATE`,
            [orderId]
        );

        if (orderResult.rows.length === 0) {
            throw new Error("ORDER_NOT_FOUND");
        }

        const order = orderResult.rows[0];

        // Validate status transition
        if (allowedTransitions[order.status] !== newStatus) {
            throw new Error("INVALID_STATUS_TRANSITION");
        }

        // Update order status
        const updatedResult = await client.query(
            `UPDATE orders
             SET status = $1
             WHERE id = $2
             RETURNING *`,
            [newStatus, orderId]
        );

        updatedOrder = updatedResult.rows[0];

        // Create notification inside the same transaction
        const notificationDetails = notificationMessages[newStatus];

        const notificationResult = await client.query(
            `INSERT INTO notifications
             (user_id, type, title, message, data)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [
                order.user_id,
                "ORDER_STATUS_UPDATED",
                notificationDetails.title,
                notificationDetails.message,
                JSON.stringify({
                    order_id: orderId,
                    status: newStatus
                })
            ]
        );

        notification = notificationResult.rows[0];

        // Commit order and notification together
        await client.query("COMMIT");

    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            console.error("Rollback failed:", rollbackError);
        }

        throw error;

    } finally {
        client.release();
    }

    // Send notification only after successful database commit
    try {
        sendToUser(
            notification.user_id,
            "NOTIFICATION_CREATED",
            notification
        );
    } catch (error) {
        console.error("WebSocket notification delivery failed:", error);
    }

    return updatedOrder;
};
