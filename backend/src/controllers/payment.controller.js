
import {
    createPayment,
    verifyPayment
} from "../services/payment.service.js";

// 1. Create payment
export const createPaymentController = async (req, res) => {
    try {
        const { orderId } = req.body;

        if (!orderId) {
            return res.status(400).json({
                success: false,
                message: "Order ID is required"
            });
        }

        const result = await createPayment(orderId, req.user.id);

        return res.status(201).json({
            success: true,
            message: "Payment order created successfully",
            ...result
        });

    } catch (error) {
        console.error("Create payment error:", error);

        const conflictErrors = [
            "Order not found",
            "Order is not pending",
            "Payment already initiated for this order"
        ];

        if (conflictErrors.includes(error.message)) {
            return res.status(409).json({
                success: false,
                message: error.message
            });
        }

        if (error.message === "Invalid order amount") {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        return res.status(502).json({
            success: false,
            message: "Unable to create payment with payment provider"
        });
    }
};


// 2. Verify payment
export const verifyPaymentController = async (req, res) => {
    try {
        const {
            orderId,
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature
        } = req.body;

        if (
            !orderId ||
            !razorpay_order_id ||
            !razorpay_payment_id ||
            !razorpay_signature
        ) {
            return res.status(400).json({
                success: false,
                message: "All payment details are required"
            });
        }

        const result = await verifyPayment(
            orderId,
            req.user.id,
            razorpay_order_id,
            razorpay_payment_id,
            razorpay_signature
        );

        return res.status(200).json({
            success: true,
            ...result
        });

    } catch (error) {
        console.error("Verify payment error:", error);

        const notFoundErrors = [
            "Payment not found"
        ];

        if (notFoundErrors.includes(error.message)) {
            return res.status(404).json({
                success: false,
                message: error.message
            });
        }

        const badRequestErrors = [
            "Invalid Razorpay order ID",
            "Invalid payment signature",
            "Payment details do not match",
            "Payment is not captured"
        ];

        if (badRequestErrors.includes(error.message)) {
            return res.status(400).json({
                success: false,
                message: error.message
            });
        }

        const conflictErrors = [
            "A different payment is already recorded",
            "Order is not pending"
        ];

        if (conflictErrors.includes(error.message)) {
            return res.status(409).json({
                success: false,
                message: error.message
            });
        }

        return res.status(502).json({
            success: false,
            message: "Payment verification failed with payment provider"
        });
    }
};
