
import pool from "../config/db.js";
import {
    sendToUser
} from "../config/websocket.js";

// 1. Create and broadcast notification to one user
export const createNotification = async ({
    userId,
    type,
    title,
    message,
    data = {}
}) => {
    const result = await pool.query(
        `INSERT INTO notifications
         (user_id, type, title, message, data)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING *`,
        [userId, type, title, message, data]
    );

    const notification = result.rows[0];

    sendToUser(userId, "NOTIFICATION_CREATED", notification);

    return notification;
};


// 2. Create notification for all admins
export const createAdminNotification = async ({
    type,
    title,
    message,
    data = {}
}) => {
    const result = await pool.query(
        `INSERT INTO notifications
         (user_id, type, title, message, data)
         SELECT id, $1, $2, $3, $4
         FROM users
         WHERE role = 'ADMIN'
         RETURNING *`,
        [type, title, message, data]
    );

    const notifications = result.rows;

    // Send each admin their own saved notification
    for (const notification of notifications) {
        sendToUser(
            notification.user_id,
            "NOTIFICATION_CREATED",
            notification
        );
    }

    return notifications;
};


// 3. Get notifications belonging to a user
export const getUserNotifications = async (
    userId,
    unreadOnly = false
) => {
    const result = await pool.query(
        `SELECT *
         FROM notifications
         WHERE user_id = $1
         AND ($2::boolean = false OR is_read = false)
         ORDER BY created_at DESC`,
        [userId, unreadOnly]
    );

    const unreadResult = await pool.query(
        `SELECT COUNT(*)::int AS unread_count
         FROM notifications
         WHERE user_id = $1
         AND is_read = false`,
        [userId]
    );

    return {
        notifications: result.rows,
        unread_count: unreadResult.rows[0].unread_count
    };
};


// 4. Mark one notification as read
export const markNotificationAsRead = async (
    notificationId,
    userId
) => {
    const result = await pool.query(
        `UPDATE notifications
         SET is_read = true
         WHERE id = $1
         AND user_id = $2
         RETURNING *`,
        [notificationId, userId]
    );

    return result.rows[0] || null;
};


// 5. Mark all notifications as read
export const markAllNotificationsAsRead = async (userId) => {
    const result = await pool.query(
        `UPDATE notifications
         SET is_read = true
         WHERE user_id = $1
         AND is_read = false
         RETURNING id`,
        [userId]
    );

    return result.rowCount;
};
