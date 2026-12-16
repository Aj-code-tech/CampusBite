
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback
} from 'react'

import { cartService } from '../services/cartService'
import { useAuth } from './AuthContext'

const CartContext = createContext(null)

export function CartProvider({ children }) {
  const { isAuthenticated } = useAuth()

  const [cart, setCart] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)

  // Fetch complete cart from backend
  const refreshCart = useCallback(async () => {
    if (!isAuthenticated) {
      setCart(null)
      return
    }

    try {
      setIsLoading(true)
      setError(null)

      const data = await cartService.getCart()

      setCart(data)

      return data
    } catch (err) {
      const msg = err instanceof Error
        ? err.message
        : 'Failed to fetch cart'

      setError(msg)
      throw err
    } finally {
      setIsLoading(false)
    }
  }, [isAuthenticated])

  useEffect(() => {
    refreshCart().catch(() => {})
  }, [refreshCart])

  // Add item to cart
  const addToCart = async (itemId, quantity = 1) => {
    try {
      setIsLoading(true)
      setError(null)

      const data = await cartService.addToCart(itemId, quantity)

      // Fetch complete cart after mutation
      await refreshCart()

      return data
    } catch (err) {
      const msg = err instanceof Error
        ? err.message
        : 'Failed to add item to cart'

      setError(msg)
      throw err
    } finally {
      setIsLoading(false)
    }
  }

  // Update item quantity
  const updateCartItem = async (menuItemId, quantity) => {
    try {
      setIsLoading(true)
      setError(null)

      const data = await cartService.updateCartItem(
        menuItemId,
        quantity
      )

      // Fetch updated cart
      await refreshCart()

      return data
    } catch (err) {
      const msg = err instanceof Error
        ? err.message
        : 'Failed to update cart'

      setError(msg)
      throw err
    } finally {
      setIsLoading(false)
    }
  }

  // Remove item from cart
  const deleteCartItem = async (menuItemId) => {
    try {
      setIsLoading(true)
      setError(null)

      const data = await cartService.deleteCartItem(menuItemId)

      // Fetch updated cart
      await refreshCart()

      return data
    } catch (err) {
      const msg = err instanceof Error
        ? err.message
        : 'Failed to remove item'

      setError(msg)
      throw err
    } finally {
      setIsLoading(false)
    }
  }

  // Clear entire cart
  const clearCart = async () => {
    try {
      setIsLoading(true)
      setError(null)

      const data = await cartService.clearCart()

      await refreshCart()

      return data
    } catch (err) {
      const msg = err instanceof Error
        ? err.message
        : 'Failed to clear cart'

      setError(msg)
      throw err
    } finally {
      setIsLoading(false)
    }
  }

  // Calculate total number of items
  const totalItemCount = cart?.items?.reduce(
    (acc, item) => acc + Number(item.quantity || 0),
    0
  ) || 0

  return (
    <CartContext.Provider
      value={{
        cart,
        isLoading,
        error,
        totalItemCount,
        refreshCart,
        addToCart,
        updateCartItem,
        deleteCartItem,
        clearCart
      }}
    >
      {children}
    </CartContext.Provider>
  )
}

export function useCart() {
  const context = useContext(CartContext)

  if (!context) {
    throw new Error('useCart must be used within a CartProvider')
  }

  return context
}
