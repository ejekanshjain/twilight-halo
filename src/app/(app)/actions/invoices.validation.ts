import { z } from 'zod'
import {
  INVOICE_REFUND_STATUSES,
  INVOICE_SETTLEMENT_STATUSES,
  INVOICE_STATUSES,
  PAYMENT_METHODS
} from '~/lib/billing-domain'
import { MAX_CURRENCY_FRACTION_DIGITS, MAX_ORDER_ITEMS } from '~/lib/constants'
import {
  optionalNullableEmailValidation,
  optionalNullableNotesValidation,
  optionalNullablePhoneFieldValidation,
  optionalNullableTaxNumberValidation,
  optionalReferenceValidation,
  paymentReceivedAtValidation,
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

export const closeSessionWithInvoiceSchema = z.object({
  restaurantId: stringValidation,
  sessionId: stringValidation,
  customer: customerSnapshotSchema.optional()
})

const paymentAmountValidation = z
  .string()
  .trim()
  .regex(
    new RegExp(`^\\d+(\\.\\d{1,${MAX_CURRENCY_FRACTION_DIGITS}})?$`),
    'Enter a valid amount'
  )
  .refine(v => Number(v) > 0, 'Amount must be greater than zero')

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
    status: z.array(z.enum(INVOICE_STATUSES)).optional(),
    settlementStatus: z.array(z.enum(INVOICE_SETTLEMENT_STATUSES)).optional(),
    refundStatus: z.array(z.enum(INVOICE_REFUND_STATUSES)).optional()
  })
  .optional()
