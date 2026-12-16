
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react'

import { notificationService } from '../services/notificationService'
import { wsClient } from '../services/websocket'
import { useAuth } from './AuthContext'
import { playNotificationSound } from '../utils/sound'

const NotificationContext = createContext(null)

export function NotificationProvider({ children }) {
  const { isAuthenticated } = useAuth()

  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [isLoading, setIsLoading] = useState(false)

  // 1. Fetch notifications from backend
  const refreshNotifications = useCallback(async () => {
    if (!isAuthenticated) {
      setNotifications([])
      setUnreadCount(0)
      setIsLoading(false)
      return
    }

    try {
      setIsLoading(true)

      const data = await notificationService.listNotifications()

      const notifs = Array.isArray(data)
        ? data
        : data?.notifications || []

      const unread =
        typeof data?.unread_count === 'number'
          ? data.unread_count
          : notifs.filter((notification) => !notification.is_read).length

      setNotifications(notifs)
      setUnreadCount(unread)

    } catch (error) {
      console.error('Failed to fetch notifications:', error)

    } finally {
      setIsLoading(false)
    }
  }, [isAuthenticated])

  // 2. Fetch notifications whenever authentication changes
  useEffect(() => {
    refreshNotifications()
  }, [refreshNotifications])

  // 3. Listen for real-time WebSocket events
  useEffect(() => {
    if (!isAuthenticated) return

    // New notification received
    const handleNewNotification = (payload) => {
      if (!payload?.id) return

      setNotifications((prev) => {
        // Prevent duplicate notifications
        if (prev.some((notification) => notification.id === payload.id)) {
          return prev
        }

        // Update unread count only for a new unread notification
        if (!payload.is_read) {
          setUnreadCount((count) => count + 1)
        }

        playNotificationSound()

        return [payload, ...prev]
      })
    }

    // Order status changed
    const handleOrderStatusUpdate = () => {
      refreshNotifications()
      playNotificationSound()
    }

    // New order received by admin
    const handleNewOrder = () => {
      refreshNotifications()
      playNotificationSound()
    }

    // Refresh after WebSocket reconnects
    const handleReconnect = () => {
      refreshNotifications()
    }

    const unsubNotif = wsClient.on(
      'NOTIFICATION_CREATED',
      handleNewNotification
    )

    const unsubOrder = wsClient.on(
      'ORDER_STATUS_UPDATED',
      handleOrderStatusUpdate
    )

    const unsubNewOrder = wsClient.on(
      'NEW_ORDER',
      handleNewOrder
    )

    const unsubConnect = wsClient.on(
      '_connected',
      handleReconnect
    )

    // Remove listeners when component unmounts
    // or user becomes unauthenticated
    return () => {
      unsubNotif()
      unsubOrder()
      unsubNewOrder()
      unsubConnect()
    }

  }, [isAuthenticated, refreshNotifications])

  // 4. Mark a particular notification as read
  const markAsRead = async (id) => {
    try {
      await notificationService.markAsRead(id)

      setNotifications((prev) => {
        const notification = prev.find((n) => n.id === id)

        // Do nothing if already read or not found
        if (!notification || notification.is_read) {
          return prev
        }

        setUnreadCount((count) => Math.max(0, count - 1))

        return prev.map((n) =>
          n.id === id
            ? { ...n, is_read: true }
            : n
        )
      })

    } catch (error) {
      console.error('Failed to mark notification as read:', error)
    }
  }

  // 5. Mark all notifications as read
  const markAllAsRead = async () => {
    try {
      await notificationService.markAllAsRead()

      setNotifications((prev) =>
        prev.map((notification) => ({
          ...notification,
          is_read: true,
        }))
      )

      setUnreadCount(0)

    } catch (error) {
      console.error('Failed to mark all notifications as read:', error)
    }
  }

  // 6. Provide notification data and functions to components
  return (
    <NotificationContext.Provider
      value={{
        notifications,
        unreadCount,
        isLoading,
        refreshNotifications,
        markAsRead,
        markAllAsRead,
      }}
    >
      {children}
    </NotificationContext.Provider>
  )
}

// 7. Custom hook
export function useNotifications() {
  const context = useContext(NotificationContext)

  if (!context) {
    throw new Error(
      'useNotifications must be used within a NotificationProvider'
    )
  }

  return context
}
