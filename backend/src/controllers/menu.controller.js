import {
    getAllMenuItems,
    getMenuItemById,
    createMenuItem,
    updateMenuItem,
    deleteMenuItem
} from "../services/menu.service.js";

// 1. Get all menu items
export const getAllMenu = async (req, res) => {
    try {
        const menuItems = await getAllMenuItems();

        return res.status(200).json({
            success: true,
            count: menuItems.length,
            items: menuItems
        });
    } catch (error) {
        console.error("Get menu error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch menu"
        });
    }
};

// 2. Get menu item by ID
export const getMenuById = async (req, res) => {
    try {
        const { id } = req.params;
        const menuItem = await getMenuItemById(id);

        if (!menuItem) {
            return res.status(404).json({
                success: false,
                message: "Menu item not found"
            });
        }

        return res.status(200).json({
            success: true,
            menuItem
        });
    } catch (error) {
        console.error("Get menu item error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch menu item"
        });
    }
};

// 3. Create menu item
export const createMenu = async (req, res) => {
    try {
        const { name, description, price, image_url } = req.body;

        if (!name || typeof name !== "string" || !name.trim()) {
            return res.status(400).json({
                success: false,
                message: "Valid menu item name is required"
            });
        }

        if (
            price === undefined ||
            price === null ||
            price === "" ||
            !Number.isFinite(Number(price)) ||
            Number(price) < 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid non-negative price is required"
            });
        }

        if (
            image_url !== undefined &&
            image_url !== null &&
            typeof image_url !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Image URL must be a string"
            });
        }

        const menuItem = await createMenuItem(
            name.trim(),
            description,
            Number(price),
            image_url?.trim() || null
        );

        return res.status(201).json({
            success: true,
            message: "Menu item created successfully",
            menuItem
        });
    } catch (error) {
        console.error("Create menu error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to create menu item"
        });
    }
};

// 4. Update menu item
export const updateMenu = async (req, res) => {
    try {
        const { id } = req.params;
        const { name, description, price, is_available, image_url } = req.body;

        if (
            !name ||
            typeof name !== "string" ||
            !name.trim() ||
            price === undefined ||
            price === null ||
            price === "" ||
            !Number.isFinite(Number(price)) ||
            Number(price) < 0 ||
            typeof is_available !== "boolean"
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid name, price and is_available are required"
            });
        }

        if (
            image_url !== undefined &&
            image_url !== null &&
            typeof image_url !== "string"
        ) {
            return res.status(400).json({
                success: false,
                message: "Image URL must be a string"
            });
        }

        const menuItem = await updateMenuItem(
            id,
            name.trim(),
            description,
            Number(price),
            is_available,
            image_url?.trim() || null
        );

        if (!menuItem) {
            return res.status(404).json({
                success: false,
                message: "Menu item not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Menu item updated successfully",
            menuItem
        });
    } catch (error) {
        console.error("Update menu error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update menu item"
        });
    }
};

// 5. Delete menu item (soft delete)
export const deleteMenu = async (req, res) => {
    try {
        const { id } = req.params;
        const deletedItem = await deleteMenuItem(id);

        if (!deletedItem) {
            return res.status(404).json({
                success: false,
                message: "Menu item not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Menu item marked as unavailable"
        });
    } catch (error) {
        console.error("Delete menu error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete menu item"
        });
    }
};