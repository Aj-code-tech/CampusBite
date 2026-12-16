import {
    createNotification,
    getUserNotifications,
    markNotificationAsRead,
    markAllNotificationsAsRead
} from "../services/notification.service.js";


// 1. Get all notifications of logged-in user
export const getNotificationsController = async (req, res) => {
    try {
        const unreadOnly = req.query.unread_only === "true";

        const result = await getUserNotifications(
            req.user.id,
            unreadOnly
        );

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        console.error("Get notifications error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to fetch notifications"
        });
    }
};


// 2. Mark a particular notification as read
export const markNotificationReadController = async (req, res) => {
    try {
        const { notificationId } = req.params;

        const notification = await markNotificationAsRead(
            notificationId,
            req.user.id
        );

        if (!notification) {
            return res.status(404).json({
                success: false,
                message: "Notification not found"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Notification marked as read",
            notification
        });

    } catch (error) {
        console.error("Mark notification read error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update notification"
        });
    }
};


// 3. Mark all notifications as read
export const markAllNotificationsReadController = async (req, res) => {
    try {
        const count = await markAllNotificationsAsRead(req.user.id);

        return res.status(200).json({
            success: true,
            message: "All notifications marked as read",
            updated_count: count
        });

    } catch (error) {
        console.error("Mark all notifications read error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to update notifications"
        });
    }
};