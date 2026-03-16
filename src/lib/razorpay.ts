import Razorpay from 'razorpay'

/**
 * Factory function to create a Razorpay payment gateway client
 * Razorpay is a payment gateway service used for processing payments in India
 * This function initializes the client with provided credentials
 *
 * @param id - Razorpay API Key ID from dashboard
 * @param secret - Razorpay API Key Secret from dashboard
 * @returns Initialized Razorpay client instance ready for payment operations
 *
 * @example
 * const razorpay = RazorpayClient(process.env.RAZORPAY_KEY_ID, process.env.RAZORPAY_KEY_SECRET)
 * // Use razorpay to create orders, fetch payments, etc.
 */
export const RazorpayClient = (id: string, secret: string) => {
  return new Razorpay({
    key_id: id,
    key_secret: secret
  })
}
