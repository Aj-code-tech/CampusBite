
import {
    createOrder,
    getUserOrders,
    getOrderById,
    getAllOrdersForAdmin,
    updateOrderStatus
} from "../services/order.service.js";

// 1. Create a new order
export const createOrderController = async (req, res) => {
    try {
        // Read idempotency key from request header
        const idempotencyKey = req.headers["idempotency-key"];

        // Validate idempotency key
        if (
            typeof idempotencyKey !== "string" ||
            !idempotencyKey.trim() ||
            idempotencyKey.length > 255
        ) {
            return res.status(400).json({
                success: false,
                message: "A valid Idempotency-Key header is required"
            });
        }

        const order = await createOrder(
            req.user.id,
            idempotencyKey.trim()
        );

        return res.status(201).json({
            success: true,
            message: "Order created successfully",
            order
        });

    } catch (error) {
        console.error("Create order error:", error);

        // Idempotency key reused incorrectly
        if (error.message === "IDEMPOTENCY_KEY_REUSED") {
            return res.status(409).json({
                success: false,
                message: "This idempotency key was already used for another request."
            });
        }

        // Request is still processing
        if (
            error.message === "IDEMPOTENCY_REQUEST_IN_PROGRESS" ||
            error.message === "IDEMPOTENCY_RECORD_NOT_FOUND"
        ) {
            return res.status(409).json({
                success: false,
                message: "This checkout request is still being processed. Please retry."
            });
        }

        if (
            error.message === "Cart not found" ||
            error.message === "Cart is empty"
        ) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        if (
            error.message?.includes("unavailable") ||
            error.message?.includes("Insufficient stock") ||
            error.message?.includes("Inventory not found")
        ) {
            return res.status(409).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to create order"
        });
    }
};


// 2. Get all orders of logged-in user
export const getUserOrdersController = async (req, res) => {
    try {
        const orders = await getUserOrders(req.user.id);

        return res.status(200).json({
            success: true,
            count: orders.length,
            orders
        });

    } catch (error) {
        console.error("Get user orders error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch orders"
        });
    }
};


// 3. Get a particular order
export const getOrderByIdController = async (req, res) => {
    try {
        const { orderId } = req.params;

        const order = await getOrderById(orderId, req.user.id);

        if (!order) {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        return res.status(200).json({
            success: true,
            order
        });

    } catch (error) {
        console.error("Get order error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch order"
        });
    }
};


// 4. Get all orders (admin only)
export const getAllOrdersForAdminController = async (req, res) => {
    try {
        const orders = await getAllOrdersForAdmin();

        return res.status(200).json({
            success: true,
            count: orders.length,
            orders
        });

    } catch (error) {
        console.error("Admin get orders error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch all orders"
        });
    }
};


// 5. Update order status (admin only)
export const updateOrderStatusController = async (req, res) => {
    try {
        const { orderId } = req.params;
        const { status } = req.body;

        const validStatuses = [
            "PREPARING",
            "READY",
            "COMPLETED"
        ];

        // Validate requested status
        if (
            typeof status !== "string" ||
            !validStatuses.includes(status)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid order status"
            });
        }

        const order = await updateOrderStatus(orderId, status);

        return res.status(200).json({
            success: true,
            message: "Order status updated successfully",
            order
        });

    } catch (error) {
        if (error.message === "ORDER_NOT_FOUND") {
            return res.status(404).json({
                success: false,
                message: "Order not found"
            });
        }

        if (error.message === "INVALID_STATUS_TRANSITION") {
            return res.status(409).json({
                success: false,
                message: "Invalid order status transition"
            });
        }

        console.error("Update order status error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update order status"
        });
    }
};
