
import express from "express";

import {
    createOrderController,
    getUserOrdersController,
    getOrderByIdController,
    getAllOrdersForAdminController,
    updateOrderStatusController
} from "../controllers/order.controller.js";

import { authenticateUser } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// All routes require authentication
router.use(authenticateUser);

// Student: Create an order
router.post("/", createOrderController);

// Admin: Get all customers' orders
router.get(
    "/admin/all",
    authorizeRoles("ADMIN"),
    getAllOrdersForAdminController
);

// Admin: Update order status
router.patch(
    "/:orderId/status",
    authorizeRoles("ADMIN"),
    updateOrderStatusController
);

// Student: Get their own orders
router.get("/", getUserOrdersController);

// Student: Get a specific order
router.get("/:orderId", getOrderByIdController);

export default router;
