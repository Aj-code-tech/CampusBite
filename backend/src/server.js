import "dotenv/config";

import { createServer } from "http";
import pool from "./config/db.js";
import { initializeWebSocket } from "./config/websocket.js";
import { connectRedis } from "./config/redis.js";

const PORT = process.env.PORT || 5000;

async function startServer() {
    try {
        // Step 1: Connect PostgreSQL
        await pool.query("SELECT NOW()");
        console.log("Database connection successful");

        // Step 2: Connect Redis BEFORE loading app.js
        await connectRedis();

        // Step 3: Load app after Redis is connected
        const { default: app } = await import("./app.js");

        // Step 4: Create HTTP server
        const server = createServer(app);

        // Step 5: Initialize WebSocket
        initializeWebSocket(server);

        // Step 6: Start server
        server.listen(PORT, () => {
            console.log(`Server running on port ${PORT}`);
            console.log("WebSocket server ready");
        });

    } catch (error) {
        console.error("Server startup failed:", error.message);
        process.exit(1);
    }
}

startServer();