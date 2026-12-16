
import { request } from './api'

export const cartService = {
  // Get logged-in user's cart
  async getCart() {
    return request('/cart', {
      method: 'GET',
    })
  },

  // Add item to cart
  async addToCart(menuItemId, quantity) {
    return request('/cart/items', {
      method: 'POST',
      body: JSON.stringify({
        menuItemId,
        quantity,
      }),
    })
  },

  // Update cart item quantity
  async updateCartItem(menuItemId, quantity) {
    return request(`/cart/items/${menuItemId}`, {
      method: 'PUT',
      body: JSON.stringify({
        quantity,
      }),
    })
  },

  // Remove item from cart
  async deleteCartItem(menuItemId) {
    return request(`/cart/items/${menuItemId}`, {
      method: 'DELETE',
    })
  },

  // Clear entire cart
  async clearCart() {
    return request('/cart', {
      method: 'DELETE',
    })
  },
}
