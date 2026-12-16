
import express from "express";

import {
    reserveStock
} from "../controllers/reservation.controller.js";

import { authenticateUser } from "../middleware/auth.middleware.js";

const router = express.Router();

// Reserve inventory (authenticated user)
router.post("/", authenticateUser, reserveStock);

export default router;
