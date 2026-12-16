
import express from "express";

import {
    queryAnalyticsController,
    queryTrendsController,
    getDashboardChartsController
} from "../controllers/analytics.controller.js";

import { authenticateUser } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = express.Router();

// Only authenticated admins can access analytics
router.use(authenticateUser);
router.use(authorizeRoles("ADMIN"));

// Natural-language analytics
router.post("/query", queryAnalyticsController);

// Sales trends
router.post("/trends", queryTrendsController);

// Dashboard charts
router.post("/charts", getDashboardChartsController);

export default router;
