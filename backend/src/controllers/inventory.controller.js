
import {
    getAllInventory,
    getInventoryByMenuItemId,
    setInventoryQuantity
} from "../services/inventory.service.js";

// 1. Get all inventory
export const getInventory = async (req, res) => {
    try {
        const inventory = await getAllInventory();

        return res.status(200).json({
            success: true,
            count: inventory.length,
            inventory
        });

    } catch (error) {
        console.error("Get inventory error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch inventory"
        });
    }
};

// 2. Get inventory by menu item ID
export const getInventoryById = async (req, res) => {
    try {
        const { id } = req.params;

        const inventory = await getInventoryByMenuItemId(id);

        if (!inventory) {
            return res.status(404).json({
                success: false,
                message: "Inventory record not found"
            });
        }

        return res.status(200).json({
            success: true,
            inventory
        });

    } catch (error) {
        console.error("Get inventory by ID error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch inventory"
        });
    }
};

// 3. Add or update inventory quantity
export const updateInventory = async (req, res) => {
    try {
        const { id } = req.params;
        const { quantity } = req.body;

        if (
            quantity === undefined ||
            !Number.isInteger(quantity) ||
            quantity < 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Quantity must be a non-negative integer"
            });
        }

        const inventory = await setInventoryQuantity(id, quantity);

        return res.status(200).json({
            success: true,
            message: "Inventory updated successfully",
            inventory
        });

    } catch (error) {
        console.error("Update inventory error:", error);

        if (error.code === "23503") {
            return res.status(404).json({
                success: false,
                message: "Menu item not found"
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to update inventory"
        });
    }
};
