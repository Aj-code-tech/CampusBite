
import pool from "../config/db.js";
import razorpay from "../config/razorpay.js";
import crypto from "crypto";

import {
    sendToUser,
    sendToRole
} from "../config/websocket.js";


// 1. Create Razorpay payment order
export const createPayment = async (orderId, userId) => {

    const orderResult = await pool.query(
        `SELECT id, total_amount, status
         FROM orders
         WHERE id = $1 AND user_id = $2`,
        [orderId, userId]
    );

    if (orderResult.rows.length === 0) {
        throw new Error("Order not found");
    }

    const order = orderResult.rows[0];

    if (order.status !== "PENDING") {
        throw new Error("Order is not pending");
    }

    // Validate payment amount
    const amountInPaise = Math.round(
        Number(order.total_amount) * 100
    );

    if (!Number.isSafeInteger(amountInPaise) || amountInPaise < 100) {
        throw new Error("Invalid order amount");
    }

    // Check whether payment already exists
    const existingPayment = await pool.query(
        `SELECT id FROM payments WHERE order_id = $1`,
        [orderId]
    );

    if (existingPayment.rows.length > 0) {
        throw new Error("Payment already initiated for this order");
    }

    // Create order on Razorpay
    const razorpayOrder = await razorpay.orders.create({
        amount: amountInPaise,
        currency: "INR",
        receipt: orderId
    });

    // Save payment details in PostgreSQL
    try {
        const paymentResult = await pool.query(
            `INSERT INTO payments
             (order_id, provider_order_id, amount, status)
             VALUES ($1, $2, $3, $4)
             RETURNING *`,
            [
                orderId,
                razorpayOrder.id,
                order.total_amount,
                "CREATED"
            ]
        );

        return {
            payment: paymentResult.rows[0],
            razorpayOrder,
            keyId: process.env.RAZORPAY_KEY_ID
        };

    } catch (error) {

        if (error.code === "23505") {
            throw new Error("Payment already initiated for this order");
        }

        throw error;
    }
};


// 2. Verify Razorpay payment and confirm order
export const verifyPayment = async (
    orderId,
    userId,
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature
) => {

    // Find payment belonging to logged-in user
    const paymentResult = await pool.query(
        `SELECT p.*, o.user_id
         FROM payments p
         JOIN orders o ON o.id = p.order_id
         WHERE p.order_id = $1 AND o.user_id = $2`,
        [orderId, userId]
    );

    if (paymentResult.rows.length === 0) {
        throw new Error("Payment not found");
    }

    const payment = paymentResult.rows[0];

    // Verify Razorpay order ID
    if (payment.provider_order_id !== razorpayOrderId) {
        throw new Error("Invalid Razorpay order ID");
    }

    // Verify signature format
    if (
        typeof razorpaySignature !== "string" ||
        !/^[a-fA-F0-9]{64}$/.test(razorpaySignature)
    ) {
        throw new Error("Invalid payment signature");
    }

    // Generate expected signature
    const expectedSignature = crypto
        .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
        .update(`${razorpayOrderId}|${razorpayPaymentId}`)
        .digest("hex");

    const received = Buffer.from(razorpaySignature, "hex");
    const expected = Buffer.from(expectedSignature, "hex");

    // Compare signatures securely
    if (!crypto.timingSafeEqual(received, expected)) {
        throw new Error("Invalid payment signature");
    }

    // Fetch actual payment details from Razorpay
    const razorpayPayment = await razorpay.payments.fetch(
        razorpayPaymentId
    );

    // Verify payment details
    if (
        razorpayPayment.order_id !== razorpayOrderId ||
        razorpayPayment.amount !== Math.round(Number(payment.amount) * 100) ||
        razorpayPayment.currency !== "INR"
    ) {
        throw new Error("Payment details do not match");
    }

    // Only captured payments can confirm an order
    if (razorpayPayment.status !== "captured") {
        throw new Error("Payment is not captured");
    }

    // Update payment, order and notifications in one transaction
    const client = await pool.connect();

    let studentNotification = null;
    let confirmedOrder = null;
    let adminIds = [];

    try {
        await client.query("BEGIN");

        // Lock payment row
        const lockedPayment = await client.query(
            `SELECT *
             FROM payments
             WHERE order_id = $1
             FOR UPDATE`,
            [orderId]
        );

        const currentPayment = lockedPayment.rows[0];

        if (!currentPayment) {
            throw new Error("Payment not found");
        }

        // Prevent a different payment from being attached
        if (
            currentPayment.provider_payment_id &&
            currentPayment.provider_payment_id !== razorpayPaymentId
        ) {
            throw new Error("A different payment is already recorded");
        }

        // Handle repeated verification safely
        if (currentPayment.status === "CAPTURED") {
            await client.query("COMMIT");

            return {
                verified: true,
                message: "Payment already verified",
                paymentId: currentPayment.provider_payment_id
            };
        }

        // Lock and verify order
        const orderResult = await client.query(
            `SELECT id, user_id, status, total_amount
             FROM orders
             WHERE id = $1 AND user_id = $2
             FOR UPDATE`,
            [orderId, userId]
        );

        if (
            orderResult.rows.length === 0 ||
            orderResult.rows[0].status !== "PENDING"
        ) {
            throw new Error("Order is not pending");
        }

        confirmedOrder = orderResult.rows[0];

        // Update payment status
        await client.query(
            `UPDATE payments
             SET provider_payment_id = $1,
                 status = 'CAPTURED',
                 updated_at = NOW()
             WHERE order_id = $2`,
            [razorpayPaymentId, orderId]
        );

        // Confirm the order
        await client.query(
            `UPDATE orders
             SET status = 'CONFIRMED',
                 updated_at = NOW()
             WHERE id = $1 AND user_id = $2`,
            [orderId, userId]
        );

        // Mark active inventory reservations as consumed
        await client.query(
            `UPDATE inventory_reservations
             SET status = 'CONSUMED'
             WHERE order_id = $1
               AND status = 'ACTIVE'`,
            [orderId]
        );

        // Create student payment notification
        const studentNotificationResult = await client.query(
            `INSERT INTO notifications
             (user_id, type, title, message, data)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [
                userId,
                "PAYMENT_SUCCESS",
                "Payment Successful!",
                "Your payment was successful. Your order is confirmed.",
                JSON.stringify({
                    order_id: orderId,
                    payment_id: razorpayPaymentId,
                    amount: confirmedOrder.total_amount,
                    status: "CONFIRMED"
                })
            ]
        );

        studentNotification = studentNotificationResult.rows[0];

        // Find all administrators
        const adminsResult = await client.query(
            `SELECT id
             FROM users
             WHERE role = 'ADMIN'`
        );

        adminIds = adminsResult.rows.map(admin => admin.id);

        // Save an order notification for every administrator
        for (const adminId of adminIds) {
            await client.query(
                `INSERT INTO notifications
                 (user_id, type, title, message, data)
                 VALUES ($1, $2, $3, $4, $5)`,
                [
                    adminId,
                    "NEW_ORDER",
                    "New Order Received!",
                    "A new paid order has been placed.",
                    JSON.stringify({
                        order_id: orderId,
                        amount: confirmedOrder.total_amount,
                        status: "CONFIRMED"
                    })
                ]
            );
        }

        await client.query("COMMIT");

    } catch (error) {

        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            console.error("Payment rollback failed:", rollbackError);
        }

        throw error;

    } finally {
        client.release();
    }

    // Send student notification after successful commit
    try {
        sendToUser(
            userId,
            "NOTIFICATION_CREATED",
            studentNotification
        );

        // Notify connected administrators
        sendToRole(
            "ADMIN",
            "NEW_ORDER",
            {
                order_id: orderId,
                status: "CONFIRMED",
                total_amount: confirmedOrder.total_amount
            }
        );

    } catch (error) {
        console.error(
            "Payment notification delivery failed:",
            error
        );
    }

    return {
        verified: true,
        message: "Payment captured and order confirmed successfully",
        paymentId: razorpayPaymentId
    };
};

// 3. Handle failed payment and cancel order
export const handlePaymentFailure = async (
    razorpayOrderId,
    razorpayPaymentId,
    failureReason
) => {
    const client = await pool.connect();

    let studentNotification = null;
    let userId = null;
    let orderId = null;

    try {
        await client.query("BEGIN");

        // Lock payment and associated order
        const paymentResult = await client.query(
            `SELECT
                p.*,
                o.user_id,
                o.status AS order_status,
                o.total_amount
             FROM payments p
             JOIN orders o ON o.id = p.order_id
             WHERE p.provider_order_id = $1
             FOR UPDATE OF p, o`,
            [razorpayOrderId]
        );

        if (paymentResult.rows.length === 0) {
            throw new Error("Payment not found");
        }

        const payment = paymentResult.rows[0];

        userId = payment.user_id;
        orderId = payment.order_id;

        // Prevent duplicate failure processing
        if (payment.status === "FAILED") {
            await client.query("COMMIT");

            return {
                processed: true,
                message: "Payment failure already processed"
            };
        }

        // Never cancel an already captured payment
        if (payment.status === "CAPTURED") {
            throw new Error("Payment is already captured");
        }

        if (payment.order_status !== "PENDING") {
            throw new Error("Order is not pending");
        }

        // Update payment status
        await client.query(
            `UPDATE payments
             SET status = 'FAILED',
                 provider_payment_id = COALESCE(provider_payment_id, $1),
                 updated_at = NOW()
             WHERE id = $2`,
            [razorpayPaymentId, payment.id]
        );

        // Cancel order
        await client.query(
            `UPDATE orders
             SET status = 'CANCELLED',
                 updated_at = NOW()
             WHERE id = $1`,
            [orderId]
        );

        // Fetch and lock active reservations
        const reservationsResult = await client.query(
            `SELECT menu_item_id, quantity
             FROM inventory_reservations
             WHERE order_id = $1
               AND status = 'ACTIVE'
             FOR UPDATE`,
            [orderId]
        );

        // Restore reserved inventory
        for (const reservation of reservationsResult.rows) {
            const inventoryResult = await client.query(
                `UPDATE inventory
                 SET quantity = quantity + $1,
                     updated_at = NOW()
                 WHERE menu_item_id = $2
                 RETURNING menu_item_id`,
                [
                    reservation.quantity,
                    reservation.menu_item_id
                ]
            );

            if (inventoryResult.rows.length === 0) {
                throw new Error(
                    "Inventory record not found for reserved item"
                );
            }
        }

        // Release inventory reservations
        await client.query(
            `UPDATE inventory_reservations
             SET status = 'RELEASED'
             WHERE order_id = $1
               AND status = 'ACTIVE'`,
            [orderId]
        );

        // Create student payment failure notification
        const notificationResult = await client.query(
            `INSERT INTO notifications
             (user_id, type, title, message, data)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING *`,
            [
                userId,
                "PAYMENT_FAILED",
                "Payment Failed",
                "Your payment could not be completed. Your order has been cancelled.",
                JSON.stringify({
                    order_id: orderId,
                    payment_id: razorpayPaymentId,
                    amount: payment.total_amount,
                    status: "CANCELLED",
                    reason: failureReason || "Payment failed"
                })
            ]
        );

        studentNotification = notificationResult.rows[0];

        await client.query("COMMIT");

    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            console.error("Payment failure rollback error:", rollbackError);
        }

        throw error;

    } finally {
        client.release();
    }

    // Send notification after successful transaction
    try {
        sendToUser(
            userId,
            "NOTIFICATION_CREATED",
            studentNotification
        );
    } catch (error) {
        console.error(
            "Payment failure notification delivery error:",
            error
        );
    }

    return {
        processed: true,
        message: "Payment failed and order cancelled successfully",
        orderId,
        paymentId: razorpayPaymentId
    };
};
