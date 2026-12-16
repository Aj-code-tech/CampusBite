import { request } from './api'

export const orderService = {
  // Create an order from the user's cart
  async createOrder(idempotencyKey) {
    return request('/orders', {
        method: 'POST',
        headers: {
            'Idempotency-Key': idempotencyKey,
        },
    })
},

  // Get orders belonging to the logged-in user
  async listOrders() {
    return request('/orders', {
      method: 'GET',
    })
  },

  // Get a specific order
  async getOrder(orderId) {
    return request(`/orders/${orderId}`, {
      method: 'GET',
    })
  },

  // Initiate Razorpay payment
  async initiatePayment(orderId) {
    return request('/payments/create', {
      method: 'POST',
      body: JSON.stringify({ orderId }),
    })
  },

  // Admin: Get all users' orders
  async listAllOrdersAdmin() {
    return request('/orders/admin/all', {
      method: 'GET',
    })
  },

  // Admin: Update order status
  async updateOrderStatus(orderId, status) {
    return request(`/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    })
  },
}