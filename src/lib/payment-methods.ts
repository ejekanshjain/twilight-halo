/**
 * Payment method values and UI labels.
 *
 * Client-safe: no DB/drizzle imports. Keep in sync with
 * `paymentMethodEnum` in `~/db/enums`.
 */

export const PAYMENT_METHODS = [
  'cash',
  'card',
  'upi',
  'bank_transfer',
  'other'
] as const

export type PaymentMethod = (typeof PAYMENT_METHODS)[number]

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Cash',
  card: 'Card',
  upi: 'UPI',
  bank_transfer: 'Bank transfer',
  other: 'Other'
}
