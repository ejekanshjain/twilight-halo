import { z } from 'zod'
import {
  invoiceRefundStatusEnum,
  invoiceSettlementStatusEnum,
  invoiceStatusEnum
} from '~/db/schema'
import { PAYMENT_METHODS } from '~/lib/payment-methods'
import {
  paymentReceivedAtValidation,
  stringValidation
} from '~/lib/validations'

export const customerSnapshotSchema = z.object({
  customerName: z.string().trim().min(1).max(255),
  customerEmail: z
    .union([z.string().trim().email().max(255), z.literal('')])
    .optional()
    .nullable(),
  customerPhone: z.string().trim().max(20).optional().nullable(),
  customerTaxNumber: z.string().trim().max(50).optional().nullable(),
  customerNotes: z.string().trim().max(1000).optional().nullable()
})

export const createInvoiceFromOrdersSchema = z.object({
  restaurantId: stringValidation,
  salesOrderIds: z.array(stringValidation).min(1).max(100),
  customer: customerSnapshotSchema
})

export const closeSessionWithInvoiceSchema = z.object({
  restaurantId: stringValidation,
  sessionId: stringValidation,
  customer: customerSnapshotSchema.optional()
})

export const recordPaymentSchema = z.object({
  restaurantId: stringValidation,
  invoiceId: stringValidation,
  method: z.enum(PAYMENT_METHODS),
  amount: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,8})?$/, 'Enter a valid amount')
    .refine(v => Number(v) > 0, 'Amount must be greater than zero'),
  paymentReference: z.string().trim().max(255).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  receivedAt: paymentReceivedAtValidation
})

export const voidPaymentSchema = z.object({
  restaurantId: stringValidation,
  paymentId: stringValidation,
  voidReason: z.string().trim().min(1).max(1000)
})

export const refundPaymentSchema = z.object({
  restaurantId: stringValidation,
  paymentId: stringValidation,
  method: z.enum(PAYMENT_METHODS),
  amount: z
    .string()
    .trim()
    .regex(/^\d+(\.\d{1,8})?$/, 'Enter a valid amount')
    .refine(v => Number(v) > 0, 'Amount must be greater than zero'),
  reason: z.string().trim().min(1).max(1000),
  paymentReference: z.string().trim().max(255).optional().nullable()
})

export const voidInvoiceSchema = z.object({
  restaurantId: stringValidation,
  invoiceId: stringValidation,
  voidReason: z.string().trim().min(1).max(1000)
})

export const listInvoicesFiltersSchema = z
  .object({
    status: z.array(z.enum(invoiceStatusEnum.enumValues)).optional(),
    settlementStatus: z
      .array(z.enum(invoiceSettlementStatusEnum.enumValues))
      .optional(),
    refundStatus: z.array(z.enum(invoiceRefundStatusEnum.enumValues)).optional()
  })
  .optional()
