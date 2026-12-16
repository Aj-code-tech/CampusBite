import express from "express";

import {
    getNotificationsController,
    markNotificationReadController,
    markAllNotificationsReadController
} from "../controllers/notification.controller.js";

import { authenticateUser } from "../middleware/auth.middleware.js";

const router = express.Router();

router.use(authenticateUser);

// GET /api/v1/notifications
router.get("/", getNotificationsController);

// PATCH /api/v1/notifications/:notificationId/read
router.patch("/:notificationId/read", markNotificationReadController);

// POST /api/v1/notifications/read-all
router.post("/read-all", markAllNotificationsReadController);

export default router;