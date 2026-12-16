
import pool from "../config/db.js";
import { sendToUser } from "../config/websocket.js";

const LOW_STOCK_THRESHOLD = Number(
    process.env.LOW_STOCK_THRESHOLD || 5
);

// Helper: Create low-stock notifications for all admins
const createLowStockAlerts = async (
    client,
    menuItemId,
    remainingQuantity
) => {
    const itemResult = await client.query(
        `SELECT name
         FROM menu_items
         WHERE id = $1`,
        [menuItemId]
    );

    if (itemResult.rows.length === 0) return [];

    const itemName = itemResult.rows[0].name;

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

// Helper: Send notifications after transaction commits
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

// 1. Get all inventory items
export const getAllInventory = async () => {
    const result = await pool.query(`
        SELECT
            i.menu_item_id,
            m.name,
            m.price,
            i.quantity,
            i.updated_at
        FROM inventory i
        JOIN menu_items m
        ON i.menu_item_id = m.id
        ORDER BY m.name
    `);

    return result.rows;
};

// 2. Get inventory by menu item ID
export const getInventoryByMenuItemId = async (menuItemId) => {
    const result = await pool.query(
        `SELECT
            i.menu_item_id,
            m.name,
            i.quantity,
            i.updated_at
         FROM inventory i
         JOIN menu_items m
         ON i.menu_item_id = m.id
         WHERE i.menu_item_id = $1`,
        [menuItemId]
    );

    return result.rows[0] || null;
};

// 3. Add or update inventory stock
export const setInventoryQuantity = async (menuItemId, quantity) => {
    const client = await pool.connect();
    let notifications = [];

    try {
        await client.query("BEGIN");

        // Lock existing inventory row
        const existingResult = await client.query(
            `SELECT quantity
             FROM inventory
             WHERE menu_item_id = $1
             FOR UPDATE`,
            [menuItemId]
        );

        const previousQuantity = existingResult.rows[0]?.quantity;

        const result = await client.query(
            `INSERT INTO inventory (menu_item_id, quantity)
             VALUES ($1, $2)
             ON CONFLICT (menu_item_id)
             DO UPDATE SET
                quantity = EXCLUDED.quantity,
                updated_at = NOW()
             RETURNING *`,
            [menuItemId, quantity]
        );

        // Alert only when stock enters the low-stock state
        const crossedThreshold =
            quantity <= LOW_STOCK_THRESHOLD &&
            (
                previousQuantity === undefined ||
                previousQuantity > LOW_STOCK_THRESHOLD
            );

        if (crossedThreshold) {
            notifications = await createLowStockAlerts(
                client,
                menuItemId,
                quantity
            );
        }

        await client.query("COMMIT");

        broadcastLowStockAlerts(notifications);

        return result.rows[0];

    } catch (error) {
        await client.query("ROLLBACK");
        throw error;

    } finally {
        client.release();
    }
};

// 4. Reserve inventory for an order
export const reserveInventory = async (
    orderId,
    menuItemId,
    quantity,
    userId
) => {
    if (!Number.isInteger(quantity) || quantity <= 0) {
        throw new Error("Quantity must be a positive integer");
    }

    const client = await pool.connect();
    let notifications = [];

    try {
        await client.query("BEGIN");

        // Verify order ownership and status
        const orderResult = await client.query(
            `SELECT id, status
             FROM orders
             WHERE id = $1 AND user_id = $2
             FOR UPDATE`,
            [orderId, userId]
        );

        if (orderResult.rows.length === 0) {
            throw new Error("Order not found or does not belong to user");
        }

        if (orderResult.rows[0].status !== "PENDING") {
            throw new Error("Order is not in PENDING status");
        }

        // Check menu item availability
        const menuResult = await client.query(
            `SELECT id
             FROM menu_items
             WHERE id = $1 AND is_available = true`,
            [menuItemId]
        );

        if (menuResult.rows.length === 0) {
            throw new Error("Menu item not found or unavailable");
        }

        // Lock inventory row
        const stockResult = await client.query(
            `SELECT quantity
             FROM inventory
             WHERE menu_item_id = $1
             FOR UPDATE`,
            [menuItemId]
        );

        if (stockResult.rows.length === 0) {
            throw new Error("Inventory record not found");
        }

        const availableStock = stockResult.rows[0].quantity;

        if (availableStock < quantity) {
            throw new Error("Insufficient inventory available");
        }

        const remainingQuantity = availableStock - quantity;

        // Deduct available stock
        await client.query(
            `UPDATE inventory
             SET quantity = $1,
                 updated_at = NOW()
             WHERE menu_item_id = $2`,
            [remainingQuantity, menuItemId]
        );

        // Create reservation
        const reservationResult = await client.query(
            `INSERT INTO inventory_reservations
             (order_id, menu_item_id, quantity, status, expires_at)
             VALUES ($1, $2, $3, 'ACTIVE',
                     NOW() + INTERVAL '10 minutes')
             RETURNING *`,
            [orderId, menuItemId, quantity]
        );

        // Alert only when stock crosses the threshold
        if (
            availableStock > LOW_STOCK_THRESHOLD &&
            remainingQuantity <= LOW_STOCK_THRESHOLD
        ) {
            notifications = await createLowStockAlerts(
                client,
                menuItemId,
                remainingQuantity
            );
        }

        await client.query("COMMIT");

        broadcastLowStockAlerts(notifications);

        return reservationResult.rows[0];

    } catch (error) {
        await client.query("ROLLBACK");
        throw error;

    } finally {
        client.release();
    }
};

// 5. Release reserved inventory
export const releaseInventory = async (reservationId) => {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const result = await client.query(
            `SELECT *
             FROM inventory_reservations
             WHERE id = $1
             FOR UPDATE`,
            [reservationId]
        );

        if (result.rows.length === 0) {
            throw new Error("Reservation not found");
        }

        const reservation = result.rows[0];

        if (reservation.status !== "ACTIVE") {
            throw new Error("Reservation is no longer active");
        }

        // Restore available stock
        await client.query(
            `UPDATE inventory
             SET quantity = quantity + $1,
                 updated_at = NOW()
             WHERE menu_item_id = $2`,
            [reservation.quantity, reservation.menu_item_id]
        );

        // Mark reservation as released
        await client.query(
            `UPDATE inventory_reservations
             SET status = 'RELEASED'
             WHERE id = $1`,
            [reservationId]
        );

        await client.query("COMMIT");

        return {
            reservationId,
            status: "RELEASED"
        };

    } catch (error) {
        await client.query("ROLLBACK");
        throw error;

    } finally {
        client.release();
    }
};

// 6. Consume reserved inventory after payment
export const consumeInventory = async (reservationId) => {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const result = await client.query(
            `SELECT *
             FROM inventory_reservations
             WHERE id = $1
             FOR UPDATE`,
            [reservationId]
        );

        if (result.rows.length === 0) {
            throw new Error("Reservation not found");
        }

        const reservation = result.rows[0];

        if (reservation.status !== "ACTIVE") {
            throw new Error("Reservation is no longer active");
        }

        if (new Date(reservation.expires_at) <= new Date()) {
            throw new Error("Reservation has expired");
        }

        // Stock was already deducted during reservation
        await client.query(
            `UPDATE inventory_reservations
             SET status = 'CONSUMED'
             WHERE id = $1`,
            [reservationId]
        );

        await client.query("COMMIT");

        return {
            reservationId,
            status: "CONSUMED"
        };

    } catch (error) {
        await client.query("ROLLBACK");
        throw error;

    } finally {
        client.release();
    }
};
