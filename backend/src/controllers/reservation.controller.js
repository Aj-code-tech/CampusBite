
import {
    reserveInventory,
    releaseInventory,
    consumeInventory
} from "../services/inventory.service.js";

// 1. Reserve stock for an order
export const reserveStock = async (req, res) => {
    try {
        const { orderId, menuItemId, quantity } = req.body;

        if (
            !orderId ||
            !menuItemId ||
            !Number.isInteger(quantity) ||
            quantity <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid orderId, menuItemId and quantity are required"
            });
        }

        const reservation = await reserveInventory(
            orderId,
            menuItemId,
            quantity,
            req.user.id
        );

        return res.status(201).json({
            success: true,
            message: "Inventory reserved successfully",
            reservation
        });

    
    } catch (error) {
        console.error("Reserve inventory error:", error);

        // 1. Check order ownership
        if (error.message === "Order not found or does not belong to user") {
            return res.status(404).json({
                success: false,
                message: error.message
            });
        }

        // 2. Check foreign key error
        if (error.code === "23503") {
            return res.status(404).json({
                success: false,
                message: "Order or menu item not found"
            });
        }

        // 3. Check order status and menu availability
        if (
            error.message === "Order is not in PENDING status" ||
            error.message === "Menu item not found or unavailable"
        ) {
            return res.status(409).json({
                success: false,
                message: error.message
            });
        }

        // 4. Check inventory
        if (
            error.message === "Insufficient inventory available" ||
            error.message === "Inventory record not found"
        ) {
            return res.status(409).json({
                success: false,
                message: error.message
            });
        }

        // 5. Other errors
        return res.status(500).json({
            success: false,
            message: "Failed to reserve inventory"
        });
    }

};
        


// 2. Release reserved stock
export const releaseStock = async (req, res) => {
    try {
        const { reservationId } = req.params;

        const result = await releaseInventory(reservationId);

        return res.status(200).json({
            success: true,
            message: "Inventory released successfully",
            result
        });

    } catch (error) {
        console.error("Release inventory error:", error);

        if (
            error.message === "Reservation not found" ||
            error.message === "Reservation is no longer active"
        ) {
            return res.status(409).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to release inventory"
        });
    }
};


// 3. Consume reserved stock after payment
export const consumeStock = async (req, res) => {
    try {
        const { reservationId } = req.params;

        const result = await consumeInventory(reservationId);

        return res.status(200).json({
            success: true,
            message: "Inventory consumed successfully",
            result
        });

    } catch (error) {
        console.error("Consume inventory error:", error);

        if (error.message === "Reservation not found") {
            return res.status(404).json({
                success: false,
                message: error.message
            });
        }

        if (
            error.message === "Reservation is no longer active" ||
            error.message === "Reservation has expired"
        ) {
            return res.status(409).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to consume inventory"
        });
    }
};
