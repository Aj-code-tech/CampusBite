
import { rateLimit } from "express-rate-limit";
import { RedisStore } from "rate-limit-redis";
import redisClient from "../config/redis.js";

const isDevelopment = process.env.NODE_ENV !== "production";

export const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,

    limit: isDevelopment ? 1000 : 100,

    standardHeaders: "draft-8",
    legacyHeaders: false,

    message: {
        success: false,
        message: "Too many requests. Please try again later."
    },

    store: new RedisStore({
        sendCommand: (...args) => redisClient.sendCommand(args),
        prefix: "campusbite:rate-limit:"
    }),

    passOnStoreError: true
});
