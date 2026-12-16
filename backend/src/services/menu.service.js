import pool from "../config/db.js";
import redisClient from "../config/redis.js";

const MENU_CACHE_TTL = 600;

// Helper: Get data from Redis safely
const getCachedData = async (key) => {
    try {
        if (!redisClient.isReady) return null;

        const cachedData = await redisClient.get(key);

        if (cachedData) {
            console.log(`Redis Cache HIT: ${key}`);
            return JSON.parse(cachedData);
        }

        console.log(`Redis Cache MISS: ${key}`);
        return null;
    } catch (error) {
        console.error("Redis GET error:", error.message);
        return null;
    }
};

// Helper: Store data in Redis safely
const setCachedData = async (key, data) => {
    try {
        if (!redisClient.isReady) return;

        await redisClient.set(
            key,
            JSON.stringify(data),
            { EX: MENU_CACHE_TTL }
        );
    } catch (error) {
        console.error("Redis SET error:", error.message);
    }
};

// Helper: Invalidate cache safely
const invalidateMenuCache = async (id = null) => {
    try {
        if (!redisClient.isReady) return;

        const keys = ["menu:all"];

        if (id !== null) {
            keys.push(`menu:item:${id}`);
        }

        await redisClient.del(keys);
        console.log("Menu cache invalidated");
    } catch (error) {
        console.error("Redis DELETE error:", error.message);
    }
};

// 1. Get all menu items
export const getAllMenuItems = async () => {
    const cacheKey = "menu:all";

    const cachedData = await getCachedData(cacheKey);

    if (cachedData !== null) {
        return cachedData;
    }

    const result = await pool.query(
        `SELECT * FROM menu_items
         WHERE is_available = true
         ORDER BY created_at DESC`
    );

    await setCachedData(cacheKey, result.rows);

    return result.rows;
};

// 2. Get menu item by ID
export const getMenuItemById = async (id) => {
    const cacheKey = `menu:item:${id}`;

    const cachedData = await getCachedData(cacheKey);

    if (cachedData !== null) {
        return cachedData;
    }

    const result = await pool.query(
        `SELECT * FROM menu_items
         WHERE id = $1`,
        [id]
    );

    const menuItem = result.rows[0] || null;

    if (menuItem) {
        await setCachedData(cacheKey, menuItem);
    }

    return menuItem;
};

// 3. Create menu item
export const createMenuItem = async (
    name,
    description,
    price,
    image_url
) => {
    const result = await pool.query(
        `INSERT INTO menu_items
         (name, description, price, image_url)
         VALUES ($1, $2, $3, $4)
         RETURNING *`,
        [name, description || null, price, image_url]
    );

    await invalidateMenuCache();

    return result.rows[0];
};

// 4. Update menu item
export const updateMenuItem = async (
    id,
    name,
    description,
    price,
    is_available,
    image_url
) => {
    const result = await pool.query(
        `UPDATE menu_items
         SET name = $1,
             description = $2,
             price = $3,
             is_available = $4,
             image_url = COALESCE($5, image_url),
             updated_at = NOW()
         WHERE id = $6
         RETURNING *`,
        [
            name,
            description || null,
            price,
            is_available,
            image_url,
            id
        ]
    );

    if (result.rows[0]) {
        await invalidateMenuCache(id);
    }

    return result.rows[0] || null;
};

// 5. Delete menu item (soft delete)
export const deleteMenuItem = async (id) => {
    const result = await pool.query(
        `UPDATE menu_items
         SET is_available = false,
             updated_at = NOW()
         WHERE id = $1
         RETURNING id`,
        [id]
    );

    if (result.rows[0]) {
        await invalidateMenuCache(id);
    }

    return result.rows[0] || null;
};