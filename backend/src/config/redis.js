
import { createClient } from "redis";

const redisClient = createClient({
    url: process.env.REDIS_URL
});

// Handle Redis connection errors
redisClient.on("error", (error) => {
    console.error("Redis Client Error:", error.message);
});

// Log successful connection
redisClient.on("connect", () => {
    console.log("Redis connecting...");
});

redisClient.on("ready", () => {
    console.log("Redis connected successfully!");
});

// Connect to Redis
export const connectRedis = async () => {
    try {
        if (!process.env.REDIS_URL) {
            console.warn("REDIS_URL is not configured. Redis disabled.");
            return;
        }

        if (!redisClient.isOpen) {
            await redisClient.connect();
        }
    } catch (error) {
        console.error("Redis connection failed:", error.message);
    }
};

export default redisClient;