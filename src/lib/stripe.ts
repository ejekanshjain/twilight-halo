import Stripe from 'stripe'

/**
 * Creates a Stripe API client using an account's secret key.
 */
export const StripeClient = (secret: string) => {
  return new Stripe(secret)
}
