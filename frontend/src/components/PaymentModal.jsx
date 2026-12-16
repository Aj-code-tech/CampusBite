import React, { useState, useRef, useEffect } from 'react'
import {
  ShieldCheck,
  Loader2,
  AlertCircle,
  X,
  CreditCard
} from 'lucide-react'

import { paymentService } from '../services/paymentService'

export function PaymentModal({
  isOpen,
  onClose,
  paymentDetails,
  onSuccess,
}) {
  const [isProcessing, setIsProcessing] = useState(false)
  const [error, setError] = useState(null)
  const [hasPaymentFailed, setHasPaymentFailed] = useState(false)

  // Prevent multiple checkout launches
  const paymentStartedRef = useRef(false)

  // Reset state when a new payment modal is opened
  useEffect(() => {
    if (isOpen) {
      setIsProcessing(false)
      setError(null)
      setHasPaymentFailed(false)
      paymentStartedRef.current = false
    }
  }, [isOpen, paymentDetails])

  if (!isOpen || !paymentDetails) return null

  const razorpayOrder = paymentDetails.razorpayOrder
  const keyId = paymentDetails.keyId
  const orderId = paymentDetails.payment?.order_id

  const formattedAmount = (
    Number(razorpayOrder?.amount || 0) / 100
  ).toFixed(2)

  const handleOpenRazorpay = () => {
    // Prevent multiple checkout launches
    if (paymentStartedRef.current || hasPaymentFailed) return

    if (!razorpayOrder?.id || !keyId || !orderId) {
      setError('Payment details are incomplete. Please try again.')
      return
    }

    if (typeof window.Razorpay === 'undefined') {
      setError(
        'Razorpay Checkout SDK is unavailable. Check your internet connection.'
      )
      return
    }

    paymentStartedRef.current = true
    setIsProcessing(true)
    setError(null)

    try {
      const options = {
        key: keyId,
        amount: razorpayOrder.amount,
        currency: razorpayOrder.currency || 'INR',
        name: 'CampusBite',
        description: 'Campus cafeteria order',
        order_id: razorpayOrder.id,

        handler: async function (response) {
          setError(null)
          setIsProcessing(true)

          try {
            await paymentService.verifyPayment({
              orderId,
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            })

            paymentStartedRef.current = false
            setIsProcessing(false)

            onSuccess(orderId)

          } catch (err) {
            paymentStartedRef.current = false
            setIsProcessing(false)

            setError(
              err instanceof Error
                ? err.message
                : 'Payment verification failed. Please contact support if money was deducted.'
            )
          }
        },

        modal: {
          ondismiss: function () {
            // Closing checkout is NOT the same as payment failure
            setIsProcessing(false)
            paymentStartedRef.current = false
          },
        },

        theme: {
          color: '#ea580c',
        },
      }

      const rzp = new window.Razorpay(options)

      rzp.on('payment.failed', function (response) {
        setIsProcessing(false)
        setHasPaymentFailed(true)

        // Do not allow another attempt on this order.
        // Backend webhook will mark payment FAILED and cancel the order.
        setError(
          response.error?.description ||
          response.error?.reason ||
          'Payment failed. Your order will be cancelled. Please create a new order to retry.'
        )
      })

      rzp.open()

    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to launch Razorpay Checkout'
      )

      setIsProcessing(false)
      paymentStartedRef.current = false
    }
  }

  const handleClose = () => {
    if (isProcessing) return

    paymentStartedRef.current = false
    onClose()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden">

        {/* Header */}
        <div className="bg-gradient-to-r from-orange-600 to-amber-600 p-6 text-white relative">

          <button
            onClick={handleClose}
            disabled={isProcessing}
            className="absolute top-4 right-4 text-white disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>

          <div className="flex items-center space-x-2 text-orange-200 text-xs font-bold uppercase mb-1">
            <ShieldCheck className="w-4 h-4" />
            <span>Secure Cafeteria Checkout</span>
          </div>

          <h3 className="text-xl font-black">
            CampusBite Checkout
          </h3>

          <p className="text-sm text-orange-100 mt-1">
            Order ID: #{orderId?.slice(0, 8)}
          </p>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">

          {/* Amount */}
          <div className="bg-gray-50 rounded-xl p-4 border flex justify-between items-center">
            <div>
              <span className="text-xs text-gray-500 uppercase font-semibold">
                Total Payable
              </span>

              <p className="text-2xl font-black text-gray-900">
                ₹{formattedAmount}
              </p>
            </div>

            <ShieldCheck className="w-8 h-8 text-emerald-600" />
          </div>

          {/* Error Message */}
          {error && (
            <div className="p-3 bg-red-50 text-red-700 text-sm rounded-xl flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <p className="text-xs text-gray-500 text-center">
            Complete your payment securely using Razorpay.
          </p>

          {/* Payment Button */}
          <button
            onClick={handleOpenRazorpay}
            disabled={isProcessing || hasPaymentFailed}
            className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl flex items-center justify-center space-x-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isProcessing ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Processing Payment...</span>
              </>
            ) : (
              <>
                <CreditCard className="w-4 h-4" />
                <span>
                  {hasPaymentFailed
                    ? 'Payment Failed'
                    : `Pay ₹${formattedAmount}`}
                </span>
              </>
            )}
          </button>

          {/* Close Button */}
          <button
            onClick={handleClose}
            disabled={isProcessing}
            className="w-full py-2 text-xs text-gray-500 hover:text-gray-700 disabled:opacity-50"
          >
            Close
          </button>

        </div>
      </div>
    </div>
  )
}

export default PaymentModal