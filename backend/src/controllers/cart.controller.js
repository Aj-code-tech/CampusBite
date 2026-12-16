
import {
    getOrCreateCart,
    getCartItems,
    addToCart,
    updateCartItem,
    removeCartItem,
    clearCart
} from "../services/cart.service.js";

// 1. Get user's cart
export const getCartController = async (req, res) => {
    try {
        const cart = await getOrCreateCart(req.user.id);
        const items = await getCartItems(req.user.id);

        return res.status(200).json({
            success: true,
            cart,
            items
        });

    } catch (error) {
        console.error("Get cart error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch cart"
        });
    }
};

// 2. Add item to cart
export const addToCartController = async (req, res) => {
    try {
        const { menuItemId, quantity } = req.body;

        if (
            !menuItemId ||
            !Number.isInteger(quantity) ||
            quantity <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Valid menuItemId and positive quantity are required"
            });
        }

        const item = await addToCart(
            req.user.id,
            menuItemId,
            quantity
        );

        return res.status(200).json({
            success: true,
            message: "Item added to cart",
            item
        });

    } catch (error) {
        console.error("Add to cart error:", error);

        if (error.message === "Menu item not found or unavailable") {
            return res.status(404).json({
                success: false,
                message: error.message
            });
        }

        return res.status(500).json({
            success: false,
            message: "Failed to add item to cart"
        });
    }
};

// 3. Update item quantity
export const updateCartItemController = async (req, res) => {
    try {
        const { menuItemId } = req.params;
        const { quantity } = req.body;

        if (!Number.isInteger(quantity) || quantity <= 0) {
            return res.status(400).json({
                success: false,
                message: "Quantity must be a positive integer"
            });
        }

        const item = await updateCartItem(
            req.user.id,
            menuItemId,
            quantity
        );

        if (!item) {
            return res.status(404).json({
                success: false,
                message: "Cart item not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Cart item updated",
            item
        });

    } catch (error) {
        console.error("Update cart error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update cart item"
        });
    }
};

// 4. Remove item
export const removeCartItemController = async (req, res) => {
    try {
        const { menuItemId } = req.params;

        const item = await removeCartItem(req.user.id, menuItemId);

        if (!item) {
            return res.status(404).json({
                success: false,
                message: "Cart item not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Item removed from cart"
        });

    } catch (error) {
        console.error("Remove cart item error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to remove cart item"
        });
    }
};

// 5. Clear cart
export const clearCartController = async (req, res) => {
    try {
        await clearCart(req.user.id);

        return res.status(200).json({
            success: true,
            message: "Cart cleared successfully"
        });

    } catch (error) {
        console.error("Clear cart error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to clear cart"
        });
    }
};
