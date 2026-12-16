
import pool from "../config/db.js";

// 1. Get or create user's cart
export const getOrCreateCart = async (userId) => {
    const result = await pool.query(
        `INSERT INTO carts (user_id)
         VALUES ($1)
         ON CONFLICT (user_id)
         DO UPDATE SET updated_at = NOW()
         RETURNING *`,
        [userId]
    );

    return result.rows[0];
};

// 2. Get cart items
export const getCartItems = async (userId) => {
    const result = await pool.query(
        `SELECT
            ci.menu_item_id,
            m.name,
            m.description,
            m.price,
            m.is_available,
            ci.quantity,
            (m.price * ci.quantity) AS subtotal
         FROM carts c
         JOIN cart_items ci ON ci.cart_id = c.id
         JOIN menu_items m ON m.id = ci.menu_item_id
         WHERE c.user_id = $1
         ORDER BY m.name`,
        [userId]
    );

    return result.rows;
};

// 3. Add item to cart
export const addToCart = async (userId, menuItemId, quantity) => {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const cart = await client.query(
            `INSERT INTO carts (user_id)
             VALUES ($1)
             ON CONFLICT (user_id)
             DO UPDATE SET updated_at = NOW()
             RETURNING id`,
            [userId]
        );

        const cartId = cart.rows[0].id;

        const menuItem = await client.query(
            `SELECT id, is_available
             FROM menu_items
             WHERE id = $1`,
            [menuItemId]
        );

        if (
            menuItem.rows.length === 0 ||
            !menuItem.rows[0].is_available
        ) {
            throw new Error("Menu item not found or unavailable");
        }

        const result = await client.query(
            `INSERT INTO cart_items
             (cart_id, menu_item_id, quantity)
             VALUES ($1, $2, $3)
             ON CONFLICT (cart_id, menu_item_id)
             DO UPDATE SET
                quantity = cart_items.quantity + EXCLUDED.quantity
             RETURNING *`,
            [cartId, menuItemId, quantity]
        );

        await client.query("COMMIT");

        return result.rows[0];

    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            console.error("Cart rollback failed:", rollbackError);
        }

        throw error;

    } finally {
        client.release();
    }
};

// 4. Update cart item quantity
export const updateCartItem = async (
    userId,
    menuItemId,
    quantity
) => {
    const result = await pool.query(
        `UPDATE cart_items ci
         SET quantity = $1
         FROM carts c
         WHERE ci.cart_id = c.id
         AND c.user_id = $2
         AND ci.menu_item_id = $3
         RETURNING ci.*`,
        [quantity, userId, menuItemId]
    );

    return result.rows[0] || null;
};

// 5. Remove item from cart
export const removeCartItem = async (userId, menuItemId) => {
    const result = await pool.query(
        `DELETE FROM cart_items ci
         USING carts c
         WHERE ci.cart_id = c.id
         AND c.user_id = $1
         AND ci.menu_item_id = $2
         RETURNING ci.*`,
        [userId, menuItemId]
    );

    return result.rows[0] || null;
};

// 6. Clear entire cart
export const clearCart = async (userId) => {
    const result = await pool.query(
        `DELETE FROM cart_items ci
         USING carts c
         WHERE ci.cart_id = c.id
         AND c.user_id = $1
         RETURNING ci.*`,
        [userId]
    );

    return result.rowCount;
};
