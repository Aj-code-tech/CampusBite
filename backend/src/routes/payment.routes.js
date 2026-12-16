import express from "express";

import {
    createPaymentController,
    verifyPaymentController
} from "../controllers/payment.controller.js";

import { authenticateUser } from "../middleware/auth.middleware.js";

const router = express.Router();

router.post("/create", authenticateUser, createPaymentController);

router.post("/verify", authenticateUser, verifyPaymentController);

export default router;