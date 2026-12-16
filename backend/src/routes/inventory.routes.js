
import express from "express";

import {
    getInventory,
    getInventoryById,
    updateInventory
} from "../controllers/inventory.controller.js";

import { authenticateUser } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// Get all inventory
router.get(
    "/",
    authenticateUser,
    authorizeRoles("ADMIN"),
    getInventory
);

// Get inventory by menu item ID
router.get(
    "/:id",
    authenticateUser,
    authorizeRoles("ADMIN"),
    getInventoryById
);

// Add or update inventory
router.put(
    "/:id",
    authenticateUser,
    authorizeRoles("ADMIN"),
    updateInventory
);

export default router;
