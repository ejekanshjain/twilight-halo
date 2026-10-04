import 'server-only'

import { eq } from 'drizzle-orm'
import type { DbTx } from '~/db'
import {
  paymentRefundsTable,
  paymentsTable,
  type invoicesTable,
  type paymentMethodEnum
} from '~/db/schema'
import { currencyDigits } from './currency'
import { AppError, AppErrorCode } from './errors'
import { formatCurrency } from './format-currency'
import {
  applyInvoicePaymentCaches,
  deriveBalanceDue,
  recomputeInvoicePaymentCaches,
  type InvoicePaymentCaches
} from './invoices'
import { money, moneyGt, moneyGte, moneyString } from './money'
import { assertAtCurrencyScale } from './validations'

/**
 * Money moving against an invoice: payments, refunds, and payment voids.
 *
 * Each function takes rows the caller has already locked, in the invoice →
 * payment order `~/lib/invoices` describes, checks the invariants that keep the
 * ledger correct, writes its rows, and refreshes the invoice caches. What stays
 * in the actions is authorization, plan gating, and the locking itself.
 *
 * The rows written here are the audit trail. A void and a refund are only ever
 * inserted or set once, never edited back.
 */

type PaymentMethod = (typeof paymentMethodEnum.enumValues)[number]
type Invoice = typeof invoicesTable.$inferSelect
type Payment = typeof paymentsTable.$inferSelect

/** The locked invoice fields every function here reads. */
type InvoiceRef = Pick<Invoice, 'id' | 'status' | 'total' | 'currencyCode'>

/** The locked payment fields the reversal functions read. */
type PaymentRef = Pick<Payment, 'id' | 'status' | 'amount' | 'refundedAmount'>

export type RecordPaymentParams = {
  restaurantId: string
  invoice: InvoiceRef
  method: PaymentMethod
  /** Amount at the invoice currency's scale. */
  amount: string
  paymentReference?: string | null
  notes?: string | null
  receivedAt?: Date
  recordedByUserId: string | null
  /** Marks the row as sample data. See `~/lib/demo-data`. */
  isDemo?: boolean
  /** Row timestamp. Only the sample data generator backdates it. */
  createdAt?: Date
}

/**
 * Record money received against an issued invoice.
 *
 * Refuses overpayment: an invoice can never take more than its balance due.
 */
export async function recordPayment(
  tx: DbTx,
  params: RecordPaymentParams
): Promise<{
  /** Enough of the row to hand straight back to `refundPayment` or `voidPayment`. */
  payment: PaymentRef & { paymentNumber: string }
  caches: InvoicePaymentCaches
  balanceDue: string
}> {
  const { invoice, amount } = params

  if (invoice.status !== 'issued') {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'Payments can only be recorded on issued invoices.'
    )
  }

  assertAtCurrencyScale(amount, invoice.currencyCode, 'Payment')
  const digits = currencyDigits(invoice.currencyCode)

  if (!moneyGt(amount, 0, digits)) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'Payment amount must be greater than zero.'
    )
  }

  // Read the balance from the payments themselves rather than from the caller's
  // copy of the invoice row, so a second payment in the same transaction cannot
  // overpay through a figure that was fetched before the first one.
  const current = await recomputeInvoicePaymentCaches(
    tx,
    invoice.id,
    invoice.total,
    invoice.currencyCode
  )
  const balanceDue = deriveBalanceDue(
    invoice.total,
    current.amountPaid,
    current.amountRefunded
  )
  if (moneyGt(amount, balanceDue, digits)) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      `Payment amount exceeds the balance due of ${formatCurrency(
        invoice.currencyCode,
        moneyString(balanceDue, digits)
      )}. Overpayment is not allowed.`
    )
  }

  const receivedAt = params.receivedAt ?? new Date()
  const timestamps = params.createdAt
    ? { createdAt: params.createdAt, updatedAt: params.createdAt }
    : {}

  const [payment] = await tx
    .insert(paymentsTable)
    .values({
      restaurantId: params.restaurantId,
      invoiceId: invoice.id,
      status: 'completed',
      method: params.method,
      paymentReference: params.paymentReference || null,
      currencyCode: invoice.currencyCode,
      amount: moneyString(amount, digits),
      refundedAmount: moneyString(0, digits),
      receivedAt,
      recordedByUserId: params.recordedByUserId,
      notes: params.notes || null,
      isDemo: params.isDemo ?? false,
      ...timestamps
    })
    .returning({
      id: paymentsTable.id,
      paymentNumber: paymentsTable.paymentNumber,
      status: paymentsTable.status,
      amount: paymentsTable.amount,
      refundedAmount: paymentsTable.refundedAmount
    })

  if (!payment) {
    throw new AppError(AppErrorCode.INTERNAL, 'Failed to record payment.')
  }

  const caches = await applyInvoicePaymentCaches(tx, invoice)

  return {
    payment,
    caches,
    balanceDue: moneyString(
      deriveBalanceDue(invoice.total, caches.amountPaid, caches.amountRefunded),
      digits
    )
  }
}

export type RefundPaymentParams = {
  invoice: InvoiceRef
  payment: PaymentRef
  method: PaymentMethod
  /** Amount at the invoice currency's scale. */
  amount: string
  reason: string
  paymentReference?: string | null
  refundedAt?: Date
  recordedByUserId: string | null
  /** Marks the row as sample data. See `~/lib/demo-data`. */
  isDemo?: boolean
  /** Row timestamp. Only the sample data generator backdates it. */
  createdAt?: Date
}

/**
 * Return part or all of a received payment.
 *
 * The payment's status follows from what is left on it, so a refund that covers
 * the whole amount lands as `refunded` and anything less as
 * `partially_refunded`. The invoice treats the refund as closing that amount:
 * the guest does not owe it again.
 */
export async function refundPayment(
  tx: DbTx,
  params: RefundPaymentParams
): Promise<{
  paymentStatus: 'refunded' | 'partially_refunded'
  refundedAmount: string
  caches: InvoicePaymentCaches
}> {
  const { invoice, payment, amount } = params

  if (invoice.status !== 'issued') {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'Cannot refund a payment on a voided invoice.'
    )
  }

  if (payment.status === 'voided') {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'Cannot refund a voided payment.'
    )
  }

  assertAtCurrencyScale(amount, invoice.currencyCode, 'Refund')
  const digits = currencyDigits(invoice.currencyCode)

  if (!moneyGt(amount, 0, digits)) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'Refund amount must be greater than zero.'
    )
  }

  const remaining = money(payment.amount).sub(payment.refundedAmount)
  if (moneyGt(amount, remaining, digits)) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      `Refund exceeds the remaining refundable amount of ${formatCurrency(
        invoice.currencyCode,
        moneyString(remaining, digits)
      )}.`
    )
  }

  const newRefunded = money(payment.refundedAmount).add(money(amount))
  const newRefundedStr = moneyString(newRefunded, digits)
  const paymentStatus = moneyGte(newRefundedStr, payment.amount, digits)
    ? ('refunded' as const)
    : ('partially_refunded' as const)

  const refundedAt = params.refundedAt ?? new Date()
  const timestamps = params.createdAt
    ? { createdAt: params.createdAt, updatedAt: params.createdAt }
    : {}

  await tx.insert(paymentRefundsTable).values({
    paymentId: payment.id,
    method: params.method,
    paymentReference: params.paymentReference || null,
    currencyCode: invoice.currencyCode,
    amount: moneyString(amount, digits),
    reason: params.reason,
    refundedAt,
    recordedByUserId: params.recordedByUserId,
    isDemo: params.isDemo ?? false,
    ...timestamps
  })

  await tx
    .update(paymentsTable)
    .set({ refundedAmount: newRefundedStr, status: paymentStatus })
    .where(eq(paymentsTable.id, payment.id))

  const caches = await applyInvoicePaymentCaches(tx, invoice)

  return { paymentStatus, refundedAmount: newRefundedStr, caches }
}

export type VoidPaymentParams = {
  invoice: InvoiceRef
  payment: PaymentRef
  voidReason: string
  voidedAt?: Date
  voidedByUserId: string | null
}

/**
 * Void a payment that should never have been recorded.
 *
 * A payment carrying refunds cannot be voided: money that actually moved is
 * returned through a refund, so the trail keeps both halves.
 */
export async function voidPayment(
  tx: DbTx,
  params: VoidPaymentParams
): Promise<InvoicePaymentCaches> {
  const { invoice, payment } = params

  if (invoice.status !== 'issued') {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'Cannot void a payment on a voided invoice.'
    )
  }

  if (payment.status === 'voided') {
    throw new AppError(AppErrorCode.CONFLICT, 'This payment is already voided.')
  }

  if (
    payment.status === 'partially_refunded' ||
    payment.status === 'refunded' ||
    moneyGt(payment.refundedAmount, 0, currencyDigits(invoice.currencyCode))
  ) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'Payments with refunds cannot be voided. Use refunds for money that was actually received.'
    )
  }

  await tx
    .update(paymentsTable)
    .set({
      status: 'voided',
      voidedAt: params.voidedAt ?? new Date(),
      voidedByUserId: params.voidedByUserId,
      voidReason: params.voidReason
    })
    .where(eq(paymentsTable.id, payment.id))

  return applyInvoicePaymentCaches(tx, invoice)
}
