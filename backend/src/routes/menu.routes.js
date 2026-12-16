
import express from "express";

import {
    getAllMenu,
    getMenuById,
    createMenu,
    updateMenu,
    deleteMenu
} from "../controllers/menu.controller.js";

import { authenticateUser } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// Public routes: Anyone can view menu
router.get("/", getAllMenu);
router.get("/:id", getMenuById);

// Admin-only routes: Manage menu
router.post("/", authenticateUser, authorizeRoles("ADMIN"), createMenu);
router.put("/:id", authenticateUser, authorizeRoles("ADMIN"), updateMenu);
router.delete("/:id", authenticateUser, authorizeRoles("ADMIN"), deleteMenu);

export default router;
