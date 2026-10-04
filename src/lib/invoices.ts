import 'server-only'

import type Decimal from 'decimal.js'
import { and, asc, eq, isNull, ne } from 'drizzle-orm'
import type { DbTx } from '~/db'
import {
  invoiceChargesTable,
  invoiceChargeTaxRatesTable,
  invoiceItemAddOnsTable,
  invoiceItemDiscountsTable,
  invoiceItemsTable,
  invoiceItemTaxRatesTable,
  invoiceOrdersTable,
  invoicesTable,
  invoiceTaxSummaryTable,
  paymentsTable,
  type invoiceRefundStatusEnum,
  type invoiceSettlementStatusEnum,
  type roundingModeEnum,
  type taxRoundingEnum
} from '~/db/schema'
import {
  calculate,
  type CalcCharge,
  type CalcItem,
  type CalcTaxRate
} from '~/lib/calculation'
import { currencyDigits } from '~/lib/currency'
import {
  money,
  moneyEq,
  moneyGt,
  moneyGte,
  moneyLt,
  moneyString
} from '~/lib/money'
import { AppError, AppErrorCode } from './errors'
import { orderHeaderTotals } from './orders'

export type SettlementStatus =
  (typeof invoiceSettlementStatusEnum.enumValues)[number]
export type RefundStatus = (typeof invoiceRefundStatusEnum.enumValues)[number]
type TaxRounding = (typeof taxRoundingEnum.enumValues)[number]
type RoundingMode = (typeof roundingModeEnum.enumValues)[number]

/**
 * Settlement status from invoice total vs money received (net paid plus
 * refunds), compared at the currency scale. A refund closes that amount; it
 * does not reopen a balance. Zero-total invoices are paid immediately on
 * issue.
 */
export function deriveSettlementStatus(
  total: string | number | Decimal,
  amountPaid: string | number | Decimal,
  digits: number,
  amountRefunded: string | number | Decimal = 0
): SettlementStatus {
  if (moneyEq(total, 0, digits)) return 'paid'
  const received = moneyString(
    money(amountPaid).add(money(amountRefunded)),
    digits
  )
  if (moneyEq(received, 0, digits)) return 'unpaid'
  if (moneyLt(received, total, digits)) return 'partially_paid'
  return 'paid'
}

/**
 * Refund status from cumulative amountRefunded vs gross received
 * (amountPaid + amountRefunded), using only non-voided payment aggregates.
 */
export function deriveRefundStatus(
  amountPaid: string | number | Decimal,
  amountRefunded: string | number | Decimal,
  digits: number
): RefundStatus {
  if (moneyEq(amountRefunded, 0, digits)) return 'none'
  const grossReceived = money(amountPaid).add(money(amountRefunded))
  if (
    moneyGte(amountRefunded, grossReceived, digits) &&
    moneyGt(grossReceived, 0, digits)
  ) {
    return 'fully_refunded'
  }
  return 'partially_refunded'
}

/**
 * balanceDue = max(total - amountPaid - amountRefunded, 0).
 * amountPaid is net of refunds, so paid + refunded is gross received. A
 * refund does not create a new amount due.
 */
export function deriveBalanceDue(
  total: string | number | Decimal,
  amountPaid: string | number | Decimal,
  amountRefunded: string | number | Decimal = 0
): Decimal {
  const due = money(total).sub(money(amountPaid)).sub(money(amountRefunded))
  return due.isNegative() ? money(0) : due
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
 * Every payment and refund is stored at the currency scale, so the sums are
 * exact. Call inside the same transaction as payment/refund/void mutations.
 */
export async function recomputeInvoicePaymentCaches(
  tx: DbTx,
  invoiceId: string,
  invoiceTotal: string,
  currencyCode: string
): Promise<InvoicePaymentCaches> {
  const digits = currencyDigits(currencyCode)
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

  let amountPaid = money(0)
  let amountRefunded = money(0)

  for (const payment of payments) {
    const amount = money(payment.amount)
    const refunded = money(payment.refundedAmount)
    amountPaid = amountPaid.add(amount.sub(refunded))
    amountRefunded = amountRefunded.add(refunded)
  }

  const amountPaidStr = moneyString(amountPaid, digits)
  const amountRefundedStr = moneyString(amountRefunded, digits)

  return {
    amountPaid: amountPaidStr,
    amountRefunded: amountRefundedStr,
    settlementStatus: deriveSettlementStatus(
      invoiceTotal,
      amountPaidStr,
      digits,
      amountRefundedStr
    ),
    refundStatus: deriveRefundStatus(amountPaidStr, amountRefundedStr, digits)
  }
}

/**
 * Recompute an invoice's payment caches and write them back.
 *
 * Every path that touches money on an invoice ends here: recording a payment,
 * refunding one, voiding one, and voiding the invoice itself. Keeping the read
 * and the write together is what stops one of them from drifting.
 */
export async function applyInvoicePaymentCaches(
  tx: DbTx,
  invoice: { id: string; total: string; currencyCode: string }
): Promise<InvoicePaymentCaches> {
  const caches = await recomputeInvoicePaymentCaches(
    tx,
    invoice.id,
    invoice.total,
    invoice.currencyCode
  )

  await tx
    .update(invoicesTable)
    .set({
      amountPaid: caches.amountPaid,
      amountRefunded: caches.amountRefunded,
      settlementStatus: caches.settlementStatus,
      refundStatus: caches.refundStatus
    })
    .where(eq(invoicesTable.id, invoice.id))

  return caches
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
  taxNumber: string | null
  addressLine1: string
  addressLine2: string | null
  city: string
  state: string | null
  postalCode: string
  country: string
  currencyCode: string
  taxRounding: TaxRounding
  roundingMode: RoundingMode
}

export type OrderForInvoice = {
  id: string
  orderNumber: string
  status: string
  restaurantId: string
  currencyCode: string
  taxRounding: TaxRounding
  roundingMode: RoundingMode
  customerName: string
  customerEmail: string | null
  customerPhone: string | null
  customerTaxNumber: string | null
  customerNotes: string | null
  total: string
  items: Array<{
    id: string
    menuItemId: string | null
    itemName: string
    categoryName: string | null
    quantity: number
    unitPrice: string
    isTaxable: boolean
    taxClassId: string | null
    taxCalculationType: 'inclusive' | 'exclusive'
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
    taxRates: CalcTaxRate[]
  }>
  /** The order's charge rows, as the order priced them. */
  charges: Array<{
    id: string
    chargeId: string | null
    name: string
    type: 'percentage' | 'flat'
    value: string
    apply: 'before_tax' | 'after_tax'
    isTaxable: boolean
    taxClassId: string | null
    taxCalculationType: 'inclusive' | 'exclusive'
    amount: string
    taxRates: CalcTaxRate[]
  }>
}

/**
 * Rounding every order on the invoice must share. Uses the values snapshotted
 * when each order was placed, so a later settings change does not rewrite money
 * guests already saw.
 */
export function resolveInvoiceRounding(orders: OrderForInvoice[]): {
  taxRounding: TaxRounding
  roundingMode: RoundingMode
} {
  const first = orders[0]
  if (!first) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'At least one completed order is required to create an invoice.'
    )
  }

  for (const order of orders) {
    if (
      order.taxRounding !== first.taxRounding ||
      order.roundingMode !== first.roundingMode
    ) {
      throw new AppError(
        AppErrorCode.BAD_REQUEST,
        'These orders used different tax rounding settings when they were placed. Invoice them in separate groups that share the same settings.'
      )
    }
  }

  return {
    taxRounding: first.taxRounding,
    roundingMode: first.roundingMode
  }
}

type InvoiceCalcItem = CalcItem & {
  order: OrderForInvoice
  source: OrderForInvoice['items'][number]
}

type InvoiceCalcCharge = CalcCharge & {
  order: OrderForInvoice
  source: OrderForInvoice['charges'][number]
}

/** Pick the rate fields by name, so row ids never reach the engine or a write. */
const rateFields = (rate: CalcTaxRate): CalcTaxRate => ({
  sortOrder: rate.sortOrder,
  name: rate.name,
  rate: rate.rate,
  exemptionType: rate.exemptionType,
  exemptionValue: rate.exemptionValue
})

/**
 * Totals for an invoice, recomputed from the order line snapshots with the
 * rounding policy and mode those orders snapshotted. Under `line` this equals
 * the sum of the order headers; under `invoice` the document gets one rounding
 * per rate, so it can differ from that sum by a minor unit per rate.
 */
export function computeInvoiceTotals(orders: OrderForInvoice[]) {
  const { taxRounding, roundingMode } = resolveInvoiceRounding(orders)
  const currencyCode = orders[0]!.currencyCode

  const items: InvoiceCalcItem[] = orders.flatMap(order =>
    order.items.map(item => ({
      id: item.id,
      price: item.unitPrice,
      quantity: item.quantity,
      discounts: item.discounts.map(discount => ({
        sortOrder: discount.sortOrder,
        name: discount.name,
        type: discount.type,
        value: discount.value,
        apply: discount.apply
      })),
      taxCalculationType: item.taxCalculationType,
      taxRates: item.taxRates.map(rateFields),
      order,
      source: item
    }))
  )

  // Each order's charge is carried at the amount that order worked out. A
  // percentage is not taken again on the combined items: an invoice for three
  // orders charges what the three orders charged. Only the tax on it is
  // recomputed, so under `invoice` it gets the document's single rounding.
  const charges: InvoiceCalcCharge[] = orders.flatMap(order =>
    order.charges.map(charge => ({
      id: charge.id,
      name: charge.name,
      type: 'flat' as const,
      value: charge.amount,
      apply: charge.apply,
      taxCalculationType: charge.taxCalculationType,
      taxRates: charge.taxRates.map(rateFields),
      order,
      source: charge
    }))
  )

  return calculate(
    items,
    {
      currencyCode,
      taxRounding,
      roundingMode
    },
    charges
  )
}

/**
 * Create an invoice + line snapshots + order links from completed orders.
 * Caller must hold appropriate locks and have validated plan/membership.
 *
 * `issuedAt` and `isDemo` exist for the sample data generator, which backdates
 * an invoice across the past week and marks it for later cleanup. Every other
 * caller leaves both alone: an invoice is issued when it is created.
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
    issuedAt?: Date
    isDemo?: boolean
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
    issuedByUserId,
    issuedAt,
    isDemo = false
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
  if (currencyCode !== restaurant.currencyCode) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'These orders are in a different currency than the restaurant.'
    )
  }

  const digits = currencyDigits(currencyCode)
  const { taxRounding, roundingMode } = resolveInvoiceRounding(orders)
  const { overall, itemsWithTotal, chargesWithTotal } =
    computeInvoiceTotals(orders)
  const settlementStatus = deriveSettlementStatus(overall.total, 0, digits)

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
      ...(issuedAt
        ? { issuedAt, createdAt: issuedAt, updatedAt: issuedAt }
        : {}),
      isDemo,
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
      restaurantTaxNumber: restaurant.taxNumber,
      restaurantAddressLine1: restaurant.addressLine1,
      restaurantAddressLine2: restaurant.addressLine2,
      restaurantCity: restaurant.city,
      restaurantState: restaurant.state,
      restaurantPostalCode: restaurant.postalCode,
      restaurantCountry: restaurant.country,
      currencyCode,
      taxRounding,
      roundingMode,
      ...orderHeaderTotals(overall),
      amountPaid: moneyString(0, digits),
      amountRefunded: moneyString(0, digits)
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

  if (overall.taxBreakdown.length) {
    await tx.insert(invoiceTaxSummaryTable).values(
      overall.taxBreakdown.map((row, index) => ({
        invoiceId: invoice.id,
        sortOrder: index,
        name: row.name,
        rate: row.rate,
        taxable: row.taxable,
        amount: row.amount
      }))
    )
  }

  // Line ids are minted here rather than read back one `RETURNING` at a time,
  // so each table takes a single statement. A bill of sixty lines would
  // otherwise make hundreds of round trips while holding the order locks.
  const items = itemsWithTotal.map(line => ({
    id: invoiceItemsTable.id.defaultFn!() as string,
    line,
    source: line.source
  }))

  if (items.length) {
    await tx.insert(invoiceItemsTable).values(
      items.map(({ id, line, source }) => ({
        id,
        salesOrderItemId: source.id,
        invoiceId: invoice.id,
        menuItemId: source.menuItemId,
        itemName: source.itemName,
        categoryName: source.categoryName,
        quantity: source.quantity,
        unitPrice: source.unitPrice,
        isTaxable: source.isTaxable,
        taxClassId: source.taxClassId,
        taxCalculationType: source.taxCalculationType,
        subtotal: line.subtotal,
        totalDiscount: line.totalDiscount,
        totalTax: line.totalTax,
        total: line.total
      }))
    )
  }

  const addOnRows = items.flatMap(({ id, source }) =>
    source.addOns.map(addOn => ({
      invoiceItemId: id,
      addOnId: addOn.addOnId,
      addOnName: addOn.addOnName,
      unitPrice: addOn.unitPrice
    }))
  )
  if (addOnRows.length) {
    await tx.insert(invoiceItemAddOnsTable).values(addOnRows)
  }

  const discountRows = items.flatMap(({ id, source }) =>
    source.discounts.map(d => ({
      invoiceItemId: id,
      sortOrder: d.sortOrder,
      name: d.name,
      type: d.type,
      value: d.value,
      apply: d.apply
    }))
  )
  if (discountRows.length) {
    await tx.insert(invoiceItemDiscountsTable).values(discountRows)
  }

  const taxRows = items.flatMap(({ id, line }) =>
    line.taxComponents.map(component => ({
      invoiceItemId: id,
      ...component
    }))
  )
  if (taxRows.length) {
    await tx.insert(invoiceItemTaxRatesTable).values(taxRows)
  }

  const charges = chargesWithTotal.map((line, sortOrder) => ({
    id: invoiceChargesTable.id.defaultFn!() as string,
    line,
    sortOrder
  }))
  if (charges.length) {
    await tx.insert(invoiceChargesTable).values(
      charges.map(({ id, line, sortOrder }) => ({
        id,
        invoiceId: invoice.id,
        salesOrderChargeId: line.source.id,
        salesOrderId: line.order.id,
        chargeId: line.source.chargeId,
        sortOrder,
        name: line.source.name,
        // The registry values the order applied, for display. The money
        // columns below are what the invoice carries.
        type: line.source.type,
        value: line.source.value,
        apply: line.source.apply,
        isTaxable: line.source.isTaxable,
        taxClassId: line.source.taxClassId,
        taxCalculationType: line.source.taxCalculationType,
        amount: line.amount,
        subtotal: line.subtotal,
        totalTax: line.totalTax,
        total: line.total
      }))
    )
  }
  const chargeTaxRows = charges.flatMap(({ id, line }) =>
    line.taxComponents.map(component => ({
      invoiceChargeId: id,
      ...component
    }))
  )
  if (chargeTaxRows.length) {
    await tx.insert(invoiceChargeTaxRatesTable).values(chargeTaxRows)
  }

  return invoice
}

/**
 * Void an issued invoice and release the orders on it.
 *
 * Terminal: `voidedAt`, `voidedByUserId`, and `voidReason` are written once and
 * never edited. `amountRefunded` and `refundStatus` are deliberately preserved,
 * since money that was actually returned stays on the record.
 *
 * `payments` is the invoice's payment rows, which the caller has locked. Every
 * one of them must already be settled: a payment still holding money is voided
 * or refunded first, so voiding never makes a balance disappear.
 */
export async function voidInvoice(
  tx: DbTx,
  params: {
    invoice: Pick<
      typeof invoicesTable.$inferSelect,
      'id' | 'status' | 'amountPaid' | 'currencyCode'
    >
    payments: readonly Pick<typeof paymentsTable.$inferSelect, 'status'>[]
    voidReason: string
    voidedAt?: Date
    voidedByUserId: string | null
  }
) {
  const { invoice } = params

  if (invoice.status !== 'issued') {
    throw new AppError(AppErrorCode.CONFLICT, 'This invoice is already voided.')
  }

  for (const payment of params.payments) {
    if (
      payment.status === 'completed' ||
      payment.status === 'partially_refunded'
    ) {
      throw new AppError(
        AppErrorCode.BAD_REQUEST,
        'Resolve all payments (void mistaken entries or fully refund received money) before voiding this invoice.'
      )
    }
  }

  const digits = currencyDigits(invoice.currencyCode)
  if (!moneyEq(invoice.amountPaid, 0, digits)) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'Invoice still has a net amount paid. Fully refund or void payments first.'
    )
  }

  const voidedAt = params.voidedAt ?? new Date()

  await tx
    .update(invoicesTable)
    .set({
      status: 'voided',
      voidedAt,
      voidedByUserId: params.voidedByUserId,
      voidReason: params.voidReason,
      amountPaid: moneyString(0, digits),
      settlementStatus: 'unpaid',
      updatedAt: voidedAt
    })
    .where(eq(invoicesTable.id, invoice.id))

  await tx
    .update(invoiceOrdersTable)
    .set({ releasedAt: voidedAt })
    .where(
      and(
        eq(invoiceOrdersTable.invoiceId, invoice.id),
        isNull(invoiceOrdersTable.releasedAt)
      )
    )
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

/**
 * Read ordering for an invoice's lines and their child rows.
 *
 * Same rule as `~/lib/orders`: nothing that reaches a page or a total may rely
 * on the order Postgres happens to return rows in. Tax and discount rows sort
 * by the `sortOrder` they were written with; lines and add-ons have no such
 * column and fall back to insertion order with the id as a stable tiebreak.
 */
export const orderedInvoiceItems = [
  asc(invoiceItemsTable.createdAt),
  asc(invoiceItemsTable.id)
]

export const withOrderedInvoiceItemRows = {
  addOns: {
    orderBy: [
      asc(invoiceItemAddOnsTable.createdAt),
      asc(invoiceItemAddOnsTable.id)
    ]
  },
  discounts: { orderBy: [asc(invoiceItemDiscountsTable.sortOrder)] },
  taxRates: { orderBy: [asc(invoiceItemTaxRatesTable.sortOrder)] }
}

/** Read ordering for an invoice's charges and their tax rows. */
export const withOrderedInvoiceCharges = {
  orderBy: [asc(invoiceChargesTable.sortOrder), asc(invoiceChargesTable.id)],
  with: {
    taxRates: { orderBy: [asc(invoiceChargeTaxRatesTable.sortOrder)] }
  }
}
