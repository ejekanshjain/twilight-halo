/**
 * Client-safe billing domain values (payments and invoices).
 *
 * No DB/drizzle imports. Keep in sync with the matching pgEnums in `~/db/enums`.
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

/** Keep in sync with `invoiceStatusEnum`. */
export const INVOICE_STATUSES = ['issued', 'voided'] as const
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number]

/** Keep in sync with `invoiceSettlementStatusEnum`. */
export const INVOICE_SETTLEMENT_STATUSES = [
  'unpaid',
  'partially_paid',
  'paid'
] as const
export type InvoiceSettlementStatus =
  (typeof INVOICE_SETTLEMENT_STATUSES)[number]

/** Keep in sync with `invoiceRefundStatusEnum`. */
export const INVOICE_REFUND_STATUSES = [
  'none',
  'partially_refunded',
  'fully_refunded'
] as const
export type InvoiceRefundStatus = (typeof INVOICE_REFUND_STATUSES)[number]
