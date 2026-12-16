import express from "express";
import cors from "cors";

import authRoutes from "./routes/auth.routes.js";
import menuRoutes from "./routes/menu.routes.js";
import inventoryRoutes from "./routes/inventory.routes.js";
import reservationRoutes from "./routes/reservation.routes.js";
import orderRoutes from "./routes/order.routes.js";
import cartRoutes from "./routes/cart.routes.js";
import paymentRoutes from "./routes/payment.routes.js";
import analyticsRoutes from "./routes/analytics.routes.js";
import notificationRoutes from "./routes/notification.routes.js";

import { apiLimiter } from "./middleware/rateLimiter.js";

const app = express();

app.set("trust proxy", 1);

app.use(cors());

// Preserve raw body for Razorpay webhook signature verification
app.use(
    express.json({
        verify: (req, res, buf) => {
            const requestPath = req.originalUrl.split("?")[0];

            if (requestPath === "/api/v1/payments/webhook") {
                req.rawBody = Buffer.from(buf);
            }
        }
    })
);

// Health check (excluded from rate limiting)
app.get("/health", (req, res) => {
    res.json({
        success: true,
        message: "CampusBite API is running"
    });
});

// Redis-based rate limiting for all API routes
app.use("/api/v1", apiLimiter);

// API routes
app.use("/api/v1/auth", authRoutes);
app.use("/api/v1/menu", menuRoutes);
app.use("/api/v1/inventory", inventoryRoutes);
app.use("/api/v1/reservations", reservationRoutes);
app.use("/api/v1/orders", orderRoutes);
app.use("/api/v1/cart", cartRoutes);
app.use("/api/v1/payments", paymentRoutes);
app.use("/api/v1/analytics", analyticsRoutes);
app.use("/api/v1/notifications", notificationRoutes);

export default app;