
import React, { useState, useRef } from 'react'
import {
  ShoppingBag,
  Trash2,
  Plus,
  Minus,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
  Loader2,
  Clock,
  CreditCard,
} from 'lucide-react'

import { useCart } from '../context/CartContext'
import { orderService } from '../services/orderService'
import { PaymentModal } from '../components/PaymentModal'

export function CartPage({ onNavigateToMenu, onOrderCreated }) {
  const {
    cart,
    isLoading,
    updateCartItem,
    deleteCartItem,
    clearCart,
    refreshCart,
  } = useCart()

  const [isCheckingOut, setIsCheckingOut] = useState(false)
  const [checkoutError, setCheckoutError] = useState(null)

  // Preserve payment details when Razorpay is closed
  const [activePayment, setActivePayment] = useState(null)
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)

  // Prevent duplicate checkout API requests
  const checkoutStartedRef = useRef(false)

  // Preserve the same idempotency key across checkout retries
  const checkoutIdempotencyKeyRef = useRef(null)

  const items = cart?.items || []

  const subtotal = items.reduce((sum, item) => {
    const price = Number(item.price ?? item.menu_item?.price ?? 0)
    const quantity = Number(item.quantity ?? 0)

    return sum + price * quantity
  }, 0)

  const total = subtotal

  // Checkout handler
  const handleCheckout = async () => {
    if (checkoutStartedRef.current || isCheckingOut) return

    // Reopen existing payment instead of creating another order
    if (activePayment) {
      setIsPaymentModalOpen(true)
      return
    }

    if (items.length === 0) return

    checkoutStartedRef.current = true
    setIsCheckingOut(true)
    setCheckoutError(null)

    // Generate a key only once for this checkout attempt.
    // Keep it if a request fails so retries use the same key.
    if (!checkoutIdempotencyKeyRef.current) {
      checkoutIdempotencyKeyRef.current = crypto.randomUUID()
    }

    const idempotencyKey = checkoutIdempotencyKeyRef.current

    try {
      // 1. Create order using the idempotency key
      const orderRes = await orderService.createOrder(idempotencyKey)
      const order = orderRes?.order || orderRes

      if (!order?.id) {
        throw new Error('Failed to create order from cart')
      }

      // 2. Initiate Razorpay payment
      const paymentRes = await orderService.initiatePayment(order.id)

      if (
        !paymentRes?.payment ||
        !paymentRes?.razorpayOrder ||
        !paymentRes?.keyId
      ) {
        throw new Error('Invalid payment details received from server')
      }

      // 3. Store payment details
      setActivePayment(paymentRes)
      setIsPaymentModalOpen(true)

    } catch (err) {
      try {
        await refreshCart()
      } catch {
        // Preserve original checkout error
      }

      setCheckoutError(
        err instanceof Error
          ? err.message
          : 'Checkout failed. Please try again.'
      )
    } finally {
      checkoutStartedRef.current = false
      setIsCheckingOut(false)
    }
  }

  // Called only after successful backend payment verification
  const handlePaymentSuccess = async (orderId) => {
    setIsPaymentModalOpen(false)
    setActivePayment(null)

    // A successful checkout is complete.
    // The next checkout must receive a new key.
    checkoutIdempotencyKeyRef.current = null

    try {
      await refreshCart()
    } catch {
      // Payment is already verified
    }

    onOrderCreated?.(orderId)
  }

  // Close modal but preserve payment details
  const handlePaymentClose = () => {
    setIsPaymentModalOpen(false)
  }

  // Show empty cart only when there is no pending payment
  if (items.length === 0 && !isLoading && !activePayment) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-6">
        <div className="w-24 h-24 bg-orange-50 rounded-3xl flex items-center justify-center mx-auto text-orange-400">
          <ShoppingBag className="w-12 h-12" />
        </div>

        <div className="space-y-2">
          <h2 className="text-2xl font-black text-gray-900">
            Your Tray is Empty
          </h2>

          <p className="text-sm text-gray-500 max-w-sm mx-auto">
            You haven't added any cafeteria items yet.
            Check out today's delicious menu!
          </p>
        </div>

        <button
          onClick={onNavigateToMenu}
          className="px-6 py-3.5 bg-orange-600 hover:bg-orange-700 text-white font-bold rounded-2xl shadow-lg shadow-orange-200 transition-all inline-flex items-center space-x-2 text-sm"
        >
          <span>Explore Menu</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    )
  }

  // Amount from existing Razorpay payment, if available
  const paymentAmount = activePayment
    ? Number(activePayment.razorpayOrder?.amount || 0) / 100
    : total

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">

      {/* Page Header */}
      <div className="flex items-center justify-between pb-6 border-b border-gray-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900">
            Your Meal Tray
          </h1>

          <p className="text-xs text-gray-500 mt-1">
            Review your items before proceeding to payment.
          </p>
        </div>

        {items.length > 0 && (
          <button
            onClick={clearCart}
            className="text-xs text-red-600 hover:text-red-700 font-semibold flex items-center space-x-1"
          >
            <Trash2 className="w-4 h-4" />
            <span>Clear Tray</span>
          </button>
        )}
      </div>

      {/* Checkout Error */}
      {checkoutError && (
        <div className="mt-6 p-4 bg-red-50 text-red-700 text-sm rounded-2xl border border-red-100 flex items-start space-x-3">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />

          <div className="space-y-1">
            <p className="font-bold">Checkout Notice</p>
            <p className="text-xs">{checkoutError}</p>
          </div>
        </div>
      )}

      {/* Existing Pending Payment Notice */}
      {activePayment && (
        <div className="mt-6 p-4 bg-amber-50 text-amber-800 rounded-2xl border border-amber-100 flex items-start gap-3">
          <Clock className="w-5 h-5 shrink-0" />

          <div>
            <p className="font-bold text-sm">
              Payment is pending
            </p>

            <p className="text-xs mt-1">
              You already have an order awaiting payment.
              Resume the existing payment instead of creating another order.
            </p>
          </div>
        </div>
      )}

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-3 gap-8">

        {/* Cart Items */}
        <div className="lg:col-span-2 space-y-4">

          {items.length === 0 ? (
            <div className="bg-white p-8 rounded-3xl border border-gray-100 text-center">
              <ShoppingBag className="w-10 h-10 text-gray-300 mx-auto mb-3" />

              <p className="font-bold text-gray-800">
                Your cart has been cleared
              </p>

              <p className="text-xs text-gray-500 mt-1">
                Your order has already been created.
                Complete its pending payment.
              </p>
            </div>
          ) : (
            items.map((item) => {
              const price = Number(
                item.price ?? item.menu_item?.price ?? 0
              )

              const quantity = Number(item.quantity ?? 0)

              const itemTotal = Number(
                item.subtotal ?? price * quantity
              )

              const itemId = item.menu_item_id || item.menuItemId

              const itemName =
                item.name || item.menu_item?.name || 'Menu Item'

              const itemImage =
                item.image_url || item.menu_item?.image_url

              return (
                <div
                  key={itemId}
                  className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm flex items-center justify-between gap-4"
                >

                  {/* Product Information */}
                  <div className="flex items-center space-x-4">
                    <div className="w-16 h-16 rounded-2xl bg-gray-100 overflow-hidden shrink-0">
                      {itemImage ? (
                        <img
                          src={itemImage}
                          alt={itemName}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-400">
                          <ShoppingBag className="w-6 h-6" />
                        </div>
                      )}
                    </div>

                    <div>
                      <h4 className="font-bold text-gray-900 text-sm">
                        {itemName}
                      </h4>

                      <p className="text-xs text-gray-400 mt-0.5">
                        ₹{price.toFixed(2)} each
                      </p>
                    </div>
                  </div>

                  {/* Quantity Controls */}
                  <div className="flex items-center space-x-4">

                    <div className="flex items-center space-x-2 bg-gray-50 border border-gray-200 rounded-xl p-1">
                      <button
                        onClick={() => {
                          if (quantity <= 1) {
                            deleteCartItem(itemId)
                          } else {
                            updateCartItem(itemId, quantity - 1)
                          }
                        }}
                        disabled={!itemId}
                        className="p-1 rounded-lg hover:bg-white text-gray-600 transition-colors disabled:opacity-50"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>

                      <span className="w-6 text-center text-xs font-bold text-gray-900">
                        {quantity}
                      </span>

                      <button
                        onClick={() =>
                          updateCartItem(itemId, quantity + 1)
                        }
                        disabled={!itemId}
                        className="p-1 rounded-lg hover:bg-white text-gray-600 transition-colors disabled:opacity-50"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* Item Total */}
                    <div className="text-right min-w-[70px]">
                      <span className="text-sm font-black text-gray-900">
                        ₹{itemTotal.toFixed(2)}
                      </span>
                    </div>

                    {/* Remove Item */}
                    <button
                      onClick={() => deleteCartItem(itemId)}
                      disabled={!itemId}
                      className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors disabled:opacity-50"
                      title="Remove item"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>

                  </div>
                </div>
              )
            })
          )}

        </div>

        {/* Order Summary */}
        <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm h-fit space-y-6">

          <h3 className="font-black text-gray-900 text-lg">
            Order Summary
          </h3>

          {/* Price Details */}
          <div className="space-y-3 text-sm text-gray-600">

            <div className="flex justify-between">
              <span>Subtotal</span>

              <span className="font-semibold text-gray-900">
                ₹{(activePayment ? paymentAmount : subtotal).toFixed(2)}
              </span>
            </div>

            <div className="pt-3 border-t border-gray-100 flex justify-between items-baseline">
              <span className="font-bold text-gray-900 text-base">
                Grand Total
              </span>

              <span className="font-black text-2xl text-orange-600">
                ₹{paymentAmount.toFixed(2)}
              </span>
            </div>

          </div>

          {/* Payment Information */}
          <div className="space-y-2 pt-2 border-t border-gray-100">
            <label className="block text-xs font-bold uppercase tracking-wider text-gray-600">
              Payment Method
            </label>

            <div className="p-3 rounded-2xl border border-orange-500 bg-orange-50/60 flex items-center justify-between">
              <span className="text-xs font-bold text-orange-950">
                Online Payment (Razorpay)
              </span>

              <span className="text-[11px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-semibold">
                Secure
              </span>
            </div>
          </div>

          {/* Inventory Reservation Notice */}
          <div className="p-3 bg-amber-50 rounded-2xl border border-amber-100 flex items-start space-x-2 text-amber-800 text-xs">
            <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />

            <span>
              Inventory is held for 10 minutes while payment is pending.
            </span>
          </div>

          {/* Checkout / Resume Payment Button */}
          <button
            onClick={handleCheckout}
            disabled={
              isCheckingOut ||
              (!activePayment && (items.length === 0 || isLoading))
            }
            className="w-full py-4 px-6 bg-orange-600 hover:bg-orange-700 text-white font-black rounded-2xl shadow-xl shadow-orange-200 transition-all flex items-center justify-center space-x-2 disabled:opacity-50 text-sm"
          >
            {isCheckingOut ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Processing Checkout...</span>
              </>
            ) : activePayment ? (
              <>
                <CreditCard className="w-5 h-5" />
                <span>Resume Payment</span>
                <ArrowRight className="w-4 h-4" />
              </>
            ) : (
              <>
                <span>Proceed to Pay</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>

          {/* Security Information */}
          <div className="flex items-center justify-center space-x-1.5 text-xs text-gray-400">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Secure Payment with Razorpay</span>
          </div>

        </div>
      </div>

      {/* Razorpay Payment Modal */}
      {activePayment && (
        <PaymentModal
          isOpen={isPaymentModalOpen}
          paymentDetails={activePayment}
          onClose={handlePaymentClose}
          onSuccess={handlePaymentSuccess}
        />
      )}

    </div>
  )
}

export default CartPage
