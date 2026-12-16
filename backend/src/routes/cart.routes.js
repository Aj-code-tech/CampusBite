
import express from "express";

import {
    getCartController,
    addToCartController,
    updateCartItemController,
    removeCartItemController,
    clearCartController
} from "../controllers/cart.controller.js";

import { authenticateUser } from "../middleware/auth.middleware.js";

const router = express.Router();

// Get user's cart
router.get("/", authenticateUser, getCartController);

// Add item to cart
router.post("/items", authenticateUser, addToCartController);

// Update cart item quantity
router.put("/items/:menuItemId", authenticateUser, updateCartItemController);

// Remove an item
router.delete("/items/:menuItemId", authenticateUser, removeCartItemController);

// Clear entire cart
router.delete("/", authenticateUser, clearCartController);

export default router;
