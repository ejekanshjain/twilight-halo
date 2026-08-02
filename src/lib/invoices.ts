import 'server-only'

import Decimal from 'decimal.js'
import { and, eq, ne } from 'drizzle-orm'
import type { DbTx } from '~/db'
import {
  invoiceItemAddOnsTable,
  invoiceItemDiscountsTable,
  invoiceItemsTable,
  invoiceItemTaxRatesTable,
  invoiceOrdersTable,
  invoicesTable,
  paymentsTable,
  type invoiceRefundStatusEnum,
  type invoiceSettlementStatusEnum
} from '~/db/schema'
import { toDecimal } from '~/lib/calculation'
import { AppError, AppErrorCode } from './errors'

export { PAYMENT_METHOD_LABELS } from '~/lib/billing-domain'
export type { PaymentMethod } from '~/lib/billing-domain'

export type SettlementStatus =
  (typeof invoiceSettlementStatusEnum.enumValues)[number]
export type RefundStatus = (typeof invoiceRefundStatusEnum.enumValues)[number]

/** Round to currency minor units (2 decimal places) for status/balance checks. */
export function roundMoney2(value: string | number | Decimal): Decimal {
  return toDecimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
}

/** Compare two amounts after rounding to 2 d.p. Returns -1, 0, or 1. */
export function compareMoney(
  a: string | number | Decimal,
  b: string | number | Decimal
): number {
  return roundMoney2(a).cmp(roundMoney2(b))
}

export function moneyEq(
  a: string | number | Decimal,
  b: string | number | Decimal
): boolean {
  return compareMoney(a, b) === 0
}

export function moneyGt(
  a: string | number | Decimal,
  b: string | number | Decimal
): boolean {
  return compareMoney(a, b) > 0
}

export function moneyGte(
  a: string | number | Decimal,
  b: string | number | Decimal
): boolean {
  return compareMoney(a, b) >= 0
}

export function moneyLt(
  a: string | number | Decimal,
  b: string | number | Decimal
): boolean {
  return compareMoney(a, b) < 0
}

/** Persistable decimal string (keeps high precision storage, not display). */
export function moneyString(value: string | number | Decimal): string {
  return toDecimal(value).toString()
}

/**
 * Settlement status from invoice total and net amountPaid (2 d.p.).
 * Zero-total invoices are paid immediately on issue.
 */
export function deriveSettlementStatus(
  total: string | number | Decimal,
  amountPaid: string | number | Decimal
): SettlementStatus {
  if (moneyEq(total, 0)) return 'paid'
  if (moneyEq(amountPaid, 0)) return 'unpaid'
  if (moneyLt(amountPaid, total)) return 'partially_paid'
  return 'paid'
}

/**
 * Refund status from cumulative amountRefunded vs gross received
 * (amountPaid + amountRefunded), using only non-voided payment aggregates.
 */
export function deriveRefundStatus(
  amountPaid: string | number | Decimal,
  amountRefunded: string | number | Decimal
): RefundStatus {
  if (moneyEq(amountRefunded, 0)) return 'none'
  const grossReceived = roundMoney2(amountPaid).add(roundMoney2(amountRefunded))
  if (moneyGte(amountRefunded, grossReceived) && moneyGt(grossReceived, 0)) {
    return 'fully_refunded'
  }
  return 'partially_refunded'
}

/**
 * balanceDue = max(total - amountPaid, 0). amountPaid is already net of refunds.
 */
export function deriveBalanceDue(
  total: string | number | Decimal,
  amountPaid: string | number | Decimal
): Decimal {
  const due = roundMoney2(total).sub(roundMoney2(amountPaid))
  return due.isNegative() ? toDecimal(0).toDecimalPlaces(2) : due
}

export type InvoicePaymentCaches = {
  amountPaid: string
  amountRefunded: string
  settlementStatus: SettlementStatus
  refundStatus: RefundStatus
}

/**
 * Recompute invoice payment caches from non-voided payments.
 *
 *   amountPaid     = Σ (payment.amount - payment.refundedAmount)
 *   amountRefunded = Σ payment.refundedAmount
 *
 * Call inside the same transaction as payment/refund/void mutations.
 */
export async function recomputeInvoicePaymentCaches(
  tx: DbTx,
  invoiceId: string,
  invoiceTotal: string
): Promise<InvoicePaymentCaches> {
  const payments = await tx
    .select({
      amount: paymentsTable.amount,
      refundedAmount: paymentsTable.refundedAmount
    })
    .from(paymentsTable)
    .where(
      and(
        eq(paymentsTable.invoiceId, invoiceId),
        ne(paymentsTable.status, 'voided')
      )
    )

  let amountPaid = toDecimal(0)
  let amountRefunded = toDecimal(0)

  for (const payment of payments) {
    const amount = toDecimal(payment.amount)
    const refunded = toDecimal(payment.refundedAmount)
    amountPaid = amountPaid.add(amount.sub(refunded))
    amountRefunded = amountRefunded.add(refunded)
  }

  const amountPaidStr = moneyString(amountPaid)
  const amountRefundedStr = moneyString(amountRefunded)

  return {
    amountPaid: amountPaidStr,
    amountRefunded: amountRefundedStr,
    settlementStatus: deriveSettlementStatus(invoiceTotal, amountPaidStr),
    refundStatus: deriveRefundStatus(amountPaidStr, amountRefundedStr)
  }
}

/**
 * Invoice/payment row locks always follow invoice → payment.
 *
 * voidInvoice locks the invoice then all of its payments. Any path that locks a
 * payment first and the invoice second deadlocks with it under concurrent load
 * (Postgres 40P01). Resolve invoiceId without locking, lock the invoice, then
 * lock the payment. Never reverse that order.
 */

/** Lock an invoice row for update; returns null if not found. */
export async function lockInvoice(
  tx: DbTx,
  invoiceId: string,
  restaurantId: string
) {
  const [row] = await tx
    .select()
    .from(invoicesTable)
    .where(
      and(
        eq(invoicesTable.id, invoiceId),
        eq(invoicesTable.restaurantId, restaurantId)
      )
    )
    .for('update')
    .limit(1)

  return row ?? null
}

/** Lock a payment row for update. Call only after the parent invoice is locked. */
export async function lockPayment(
  tx: DbTx,
  paymentId: string,
  restaurantId: string
) {
  const [row] = await tx
    .select()
    .from(paymentsTable)
    .where(
      and(
        eq(paymentsTable.id, paymentId),
        eq(paymentsTable.restaurantId, restaurantId)
      )
    )
    .for('update')
    .limit(1)

  return row ?? null
}

/**
 * Lock a payment's invoice, then the payment. Use this for refund/void payment
 * paths that only know `paymentId`.
 */
export async function lockInvoiceThenPayment(
  tx: DbTx,
  paymentId: string,
  restaurantId: string
) {
  const [paymentRef] = await tx
    .select({ invoiceId: paymentsTable.invoiceId })
    .from(paymentsTable)
    .where(
      and(
        eq(paymentsTable.id, paymentId),
        eq(paymentsTable.restaurantId, restaurantId)
      )
    )
    .limit(1)

  if (!paymentRef) return null

  const invoice = await lockInvoice(tx, paymentRef.invoiceId, restaurantId)
  if (!invoice) return null

  const payment = await lockPayment(tx, paymentId, restaurantId)
  if (!payment || payment.invoiceId !== invoice.id) return null

  return { invoice, payment }
}

export type CustomerSnapshot = {
  customerName: string
  customerEmail?: string | null
  customerPhone?: string | null
  customerTaxNumber?: string | null
  customerNotes?: string | null
}

export type RestaurantSnapshot = {
  name: string
  phone: string | null
  email: string | null
  gstin: string | null
  pan: string | null
  addressLine1: string
  addressLine2: string | null
  city: string
  state: string | null
  postalCode: string
  country: string
  currencyCode: string
}

export type OrderForInvoice = {
  id: string
  orderNumber: string
  status: string
  restaurantId: string
  currencyCode: string
  customerName: string
  customerEmail: string | null
  customerPhone: string | null
  customerTaxNumber: string | null
  customerNotes: string | null
  itemSubtotal: string
  itemTotalDiscount: string
  itemTotalTax: string
  subTotal: string
  totalDiscount: string
  totalTax: string
  total: string
  items: Array<{
    id: string
    menuItemId: string
    itemName: string
    categoryName: string | null
    quantity: number
    unitPrice: string
    isTaxable: boolean
    taxClassId: string | null
    taxCalculationType: 'inclusive' | 'exclusive'
    subtotal: string
    totalDiscount: string
    totalTax: string
    total: string
    addOns: Array<{
      addOnId: string | null
      addOnName: string
      unitPrice: string
    }>
    discounts: Array<{
      sortOrder: number
      name: string
      type: 'percentage' | 'flat'
      value: string
      apply: 'before_tax' | 'after_tax'
    }>
    taxRates: Array<{
      sortOrder: number
      name: string
      rate: string
      exemptionType: 'none' | 'percentage' | 'amount'
      exemptionValue: string
    }>
  }>
}

/**
 * Create an invoice + line snapshots + order links from completed orders.
 * Caller must hold appropriate locks and have validated plan/membership.
 */
export async function createInvoiceFromOrders(
  tx: DbTx,
  params: {
    restaurantId: string
    restaurant: RestaurantSnapshot
    orders: OrderForInvoice[]
    customer: CustomerSnapshot
    sessionId?: string | null
    tableId?: string | null
    tableName?: string | null
    issuedByUserId: string
  }
) {
  const {
    restaurantId,
    restaurant,
    orders,
    customer,
    sessionId = null,
    tableId = null,
    tableName = null,
    issuedByUserId
  } = params

  if (orders.length === 0) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'At least one completed order is required to create an invoice.'
    )
  }

  const currencyCodes = new Set(orders.map(o => o.currencyCode))
  if (currencyCodes.size !== 1) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'All orders on one invoice must share the same currency.'
    )
  }

  const currencyCode = orders[0]!.currencyCode

  let itemSubtotal = toDecimal(0)
  let itemTotalDiscount = toDecimal(0)
  let itemTotalTax = toDecimal(0)
  let subTotal = toDecimal(0)
  let totalDiscount = toDecimal(0)
  let totalTax = toDecimal(0)
  let total = toDecimal(0)

  for (const order of orders) {
    itemSubtotal = itemSubtotal.add(toDecimal(order.itemSubtotal))
    itemTotalDiscount = itemTotalDiscount.add(
      toDecimal(order.itemTotalDiscount)
    )
    itemTotalTax = itemTotalTax.add(toDecimal(order.itemTotalTax))
    subTotal = subTotal.add(toDecimal(order.subTotal))
    totalDiscount = totalDiscount.add(toDecimal(order.totalDiscount))
    totalTax = totalTax.add(toDecimal(order.totalTax))
    total = total.add(toDecimal(order.total))
  }

  const totalStr = moneyString(total)
  const settlementStatus = deriveSettlementStatus(totalStr, 0)

  const [invoice] = await tx
    .insert(invoicesTable)
    .values({
      restaurantId,
      status: 'issued',
      settlementStatus,
      refundStatus: 'none',
      sessionId,
      tableId,
      tableName,
      issuedByUserId,
      customerName: customer.customerName,
      customerEmail: customer.customerEmail || null,
      customerPhone: customer.customerPhone || null,
      customerTaxNumber: customer.customerTaxNumber || null,
      customerNotes: customer.customerNotes || null,
      restaurantName: restaurant.name,
      restaurantPhone: restaurant.phone,
      restaurantEmail: restaurant.email,
      restaurantGstin: restaurant.gstin,
      restaurantPan: restaurant.pan,
      restaurantAddressLine1: restaurant.addressLine1,
      restaurantAddressLine2: restaurant.addressLine2,
      restaurantCity: restaurant.city,
      restaurantState: restaurant.state,
      restaurantPostalCode: restaurant.postalCode,
      restaurantCountry: restaurant.country,
      currencyCode,
      itemSubtotal: moneyString(itemSubtotal),
      itemTotalDiscount: moneyString(itemTotalDiscount),
      itemTotalTax: moneyString(itemTotalTax),
      subTotal: moneyString(subTotal),
      totalDiscount: moneyString(totalDiscount),
      totalTax: moneyString(totalTax),
      total: totalStr,
      amountPaid: '0',
      amountRefunded: '0'
    })
    .returning()

  if (!invoice)
    throw new AppError(AppErrorCode.INTERNAL, 'Failed to create invoice.')

  await tx.insert(invoiceOrdersTable).values(
    orders.map(order => ({
      invoiceId: invoice.id,
      salesOrderId: order.id
    }))
  )

  for (const order of orders) {
    for (const item of order.items) {
      const [invoiceItem] = await tx
        .insert(invoiceItemsTable)
        .values({
          salesOrderItemId: item.id,
          invoiceId: invoice.id,
          menuItemId: item.menuItemId,
          itemName: item.itemName,
          categoryName: item.categoryName,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          isTaxable: item.isTaxable,
          taxClassId: item.taxClassId,
          taxCalculationType: item.taxCalculationType,
          subtotal: item.subtotal,
          totalDiscount: item.totalDiscount,
          totalTax: item.totalTax,
          total: item.total
        })
        .returning({ id: invoiceItemsTable.id })

      if (!invoiceItem)
        throw new AppError(
          AppErrorCode.INTERNAL,
          'Failed to create invoice item.'
        )

      if (item.addOns.length) {
        await tx.insert(invoiceItemAddOnsTable).values(
          item.addOns.map(addOn => ({
            invoiceItemId: invoiceItem.id,
            addOnId: addOn.addOnId,
            addOnName: addOn.addOnName,
            unitPrice: addOn.unitPrice
          }))
        )
      }

      if (item.discounts.length) {
        await tx.insert(invoiceItemDiscountsTable).values(
          item.discounts.map(d => ({
            invoiceItemId: invoiceItem.id,
            sortOrder: d.sortOrder,
            name: d.name,
            type: d.type,
            value: d.value,
            apply: d.apply
          }))
        )
      }

      if (item.taxRates.length) {
        await tx.insert(invoiceItemTaxRatesTable).values(
          item.taxRates.map(tr => ({
            invoiceItemId: invoiceItem.id,
            sortOrder: tr.sortOrder,
            name: tr.name,
            rate: tr.rate,
            exemptionType: tr.exemptionType,
            exemptionValue: tr.exemptionValue
          }))
        )
      }
    }
  }

  return invoice
}

/** Customer fingerprint for detecting differing customer details across orders. */
export function customerKey(order: {
  customerName: string
  customerEmail: string | null
  customerPhone: string | null
  customerTaxNumber: string | null
}): string {
  return [
    order.customerName.trim().toLowerCase(),
    (order.customerEmail ?? '').trim().toLowerCase(),
    (order.customerPhone ?? '').trim(),
    (order.customerTaxNumber ?? '').trim().toLowerCase()
  ].join('|')
}
