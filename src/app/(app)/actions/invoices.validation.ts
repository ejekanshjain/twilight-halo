import { z } from 'zod'
import {
  INVOICE_REFUND_STATUSES,
  INVOICE_SETTLEMENT_STATUSES,
  INVOICE_STATUSES,
  PAYMENT_METHODS
} from '~/lib/billing-domain'
import { MAX_FILTER_VALUES, MAX_ORDER_ITEMS } from '~/lib/constants'
import {
  optionalNullableEmailValidation,
  optionalNullableNotesValidation,
  optionalNullablePhoneFieldValidation,
  optionalNullableTaxNumberValidation,
  optionalReferenceValidation,
  paymentReceivedAtValidation,
  positiveMoneyStringValidation,
  requiredReasonValidation,
  stringValidation
} from '~/lib/validations'

export const customerSnapshotSchema = z.object({
  customerName: stringValidation,
  customerEmail: optionalNullableEmailValidation,
  customerPhone: optionalNullablePhoneFieldValidation,
  customerTaxNumber: optionalNullableTaxNumberValidation,
  customerNotes: optionalNullableNotesValidation
})

export const createInvoiceFromOrdersSchema = z.object({
  restaurantId: stringValidation,
  salesOrderIds: z.array(stringValidation).min(1).max(MAX_ORDER_ITEMS),
  customer: customerSnapshotSchema
})

/** Totals the invoice would carry for these orders, before creating it. */
export const previewInvoiceFromOrdersSchema =
  createInvoiceFromOrdersSchema.pick({
    restaurantId: true,
    salesOrderIds: true
  })

export const closeSessionWithInvoiceSchema = z.object({
  restaurantId: stringValidation,
  sessionId: stringValidation,
  customer: customerSnapshotSchema.optional()
})

/**
 * Payment and refund amounts: bounded decimal text with at most the ISO
 * maximum of fraction digits. The action checks the exact scale against the
 * invoice currency after it has locked the invoice.
 */
const paymentAmountValidation = positiveMoneyStringValidation

export const recordPaymentSchema = z.object({
  restaurantId: stringValidation,
  invoiceId: stringValidation,
  method: z.enum(PAYMENT_METHODS),
  amount: paymentAmountValidation,
  paymentReference: optionalReferenceValidation,
  notes: optionalNullableNotesValidation,
  receivedAt: paymentReceivedAtValidation
})

export const voidPaymentSchema = z.object({
  restaurantId: stringValidation,
  paymentId: stringValidation,
  voidReason: requiredReasonValidation
})

export const refundPaymentSchema = z.object({
  restaurantId: stringValidation,
  paymentId: stringValidation,
  method: z.enum(PAYMENT_METHODS),
  amount: paymentAmountValidation,
  reason: requiredReasonValidation,
  paymentReference: optionalReferenceValidation
})

export const voidInvoiceSchema = z.object({
  restaurantId: stringValidation,
  invoiceId: stringValidation,
  voidReason: requiredReasonValidation
})

export const listInvoicesFiltersSchema = z
  .object({
    status: z.array(z.enum(INVOICE_STATUSES)).max(MAX_FILTER_VALUES).optional(),
    settlementStatus: z
      .array(z.enum(INVOICE_SETTLEMENT_STATUSES))
      .max(MAX_FILTER_VALUES)
      .optional(),
    refundStatus: z
      .array(z.enum(INVOICE_REFUND_STATUSES))
      .max(MAX_FILTER_VALUES)
      .optional()
  })
  .optional()
