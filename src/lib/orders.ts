import 'server-only'

import { and, asc, eq, inArray, notInArray } from 'drizzle-orm'
import type { db, DbTx } from '~/db'
import {
  salesOrderChargesTable,
  salesOrderChargeTaxRatesTable,
  salesOrderItemAddOnsTable,
  salesOrderItemDiscountsTable,
  salesOrderItemsTable,
  salesOrderItemTaxRatesTable,
  salesOrdersTable,
  taxRatesTable,
  type chargeTypeEnum,
  type discountApplyEnum,
  type roundingModeEnum,
  type salesOrderSourceEnum,
  type salesOrderStatusEnum,
  type taxRoundingEnum
} from '~/db/schema'
import {
  calculate,
  type CalcCharge,
  type CalcDiscount,
  type CalcItem,
  type CalcResult,
  type CalcTaxCalculationType,
  type CalcTaxRate
} from './calculation'
import { AppError, AppErrorCode } from './errors'

/**
 * Writing a sales order.
 *
 * Both order paths land here: the guest checkout in `(menu)/actions/order.ts`
 * and the staff order in `(app)/actions/live-sessions.ts`. Each one resolves its
 * own lines, since a cart and a staff form arrive in different shapes, then
 * hands the priced lines over. Everything past that point, the engine call, the
 * header columns, and the rows, is written once here.
 *
 * Authorization, plan gating, quota, and row locks stay in the actions. This
 * module assumes the caller has already earned the write.
 */

type TaxRounding = (typeof taxRoundingEnum.enumValues)[number]
type RoundingMode = (typeof roundingModeEnum.enumValues)[number]
type SalesOrderSource = (typeof salesOrderSourceEnum.enumValues)[number]
type SalesOrderStatus = (typeof salesOrderStatusEnum.enumValues)[number]

/** A tax class's rates, with the pricing style the class applies. */
export type TaxClassRates = {
  includedInPrice: boolean
  rates: CalcTaxRate[]
}

/**
 * Tax rates for the given classes, grouped by class id.
 *
 * Takes `db` or a transaction, since the order paths load this before opening
 * their transaction and the caller decides which.
 */
export async function loadTaxRatesByClass(
  client: DbTx | typeof db,
  taxClassIds: readonly string[]
): Promise<Map<string, TaxClassRates>> {
  const byClass = new Map<string, TaxClassRates>()
  if (!taxClassIds.length) return byClass

  const rows = await client.query.taxRatesTable.findMany({
    where: inArray(taxRatesTable.taxClassId, [...new Set(taxClassIds)]),
    columns: { taxClassId: true, name: true, rate: true, priority: true },
    with: { taxClass: { columns: { includedInPrice: true } } }
  })

  for (const row of rows) {
    const entry = byClass.get(row.taxClassId) ?? {
      includedInPrice: row.taxClass.includedInPrice,
      rates: []
    }
    entry.rates.push({
      sortOrder: row.priority,
      name: row.name,
      rate: row.rate,
      // Orders carry no exemptions: only an invoice line can be exempted, and
      // nothing in the product writes one yet.
      exemptionType: 'none',
      exemptionValue: '0'
    })
    byClass.set(row.taxClassId, entry)
  }

  return byClass
}

/**
 * How one menu item is taxed, from its own tax class.
 *
 * An item that is not taxable, or whose class has no rates, comes back
 * exclusive with no rates, which is what an untaxed line is.
 */
export function taxTreatmentFor(
  item: { isTaxable: boolean; taxClassId?: string | null },
  byClass: Map<string, TaxClassRates>
): { taxCalculationType: CalcTaxCalculationType; taxRates: CalcTaxRate[] } {
  const entry =
    item.isTaxable && item.taxClassId ? byClass.get(item.taxClassId) : undefined

  return {
    taxCalculationType: entry?.includedInPrice ? 'inclusive' : 'exclusive',
    taxRates: entry?.rates ?? []
  }
}

/** One priced order line, ready to be calculated and written. */
export type OrderLine = {
  menuItemId: string | null
  itemName: string
  categoryName: string | null
  quantity: number
  /** The item price with its add-ons already added, at the currency scale. */
  unitPrice: string
  isTaxable: boolean
  taxClassId: string | null
  taxCalculationType: CalcTaxCalculationType
  taxRates: CalcTaxRate[]
  addOns: { addOnId: string | null; addOnName: string; unitPrice: string }[]
}

type OrderCalcItem = CalcItem & { line: OrderLine }

/**
 * One charge as an order carries it: the registry values it was priced from,
 * copied, so the order recomputes the same way after the registry changes.
 * `chargeId` is null once the registry row is gone.
 */
export type OrderCharge = {
  chargeId: string | null
  name: string
  type: (typeof chargeTypeEnum.enumValues)[number]
  value: string
  apply: (typeof discountApplyEnum.enumValues)[number]
  isTaxable: boolean
  taxClassId: string | null
  taxCalculationType: CalcTaxCalculationType
  taxRates: CalcTaxRate[]
}

type OrderCalcCharge = CalcCharge & { charge: OrderCharge }

/** An order's charges in the shape the engine takes, in the order given. */
function toCalcCharges(charges: readonly OrderCharge[]): OrderCalcCharge[] {
  return charges.map((charge, index) => ({
    id: String(index),
    name: charge.name,
    type: charge.type,
    value: charge.value,
    apply: charge.apply,
    taxCalculationType: charge.taxCalculationType,
    taxRates: charge.taxRates,
    charge
  }))
}

/** A charge row and its tax rows, ready to insert under an order. */
function chargeRows(
  salesOrderId: string,
  calc: readonly ReturnType<
    typeof calculate<CalcItem, OrderCalcCharge>
  >['chargesWithTotal'][number][],
  timestamps: { createdAt?: Date; updatedAt?: Date } = {}
) {
  const charges = calc.map((result, sortOrder) => ({
    id: salesOrderChargesTable.id.defaultFn!() as string,
    salesOrderId,
    chargeId: result.charge.chargeId,
    sortOrder,
    name: result.charge.name,
    type: result.charge.type,
    value: result.charge.value,
    apply: result.charge.apply,
    isTaxable: result.charge.isTaxable,
    taxClassId: result.charge.taxClassId,
    taxCalculationType: result.charge.taxCalculationType,
    amount: result.amount,
    subtotal: result.subtotal,
    totalTax: result.totalTax,
    total: result.total,
    ...timestamps
  }))
  const taxRates = calc.flatMap((result, index) =>
    result.taxComponents.map(component => ({
      ...component,
      salesOrderChargeId: charges[index]!.id,
      ...timestamps
    }))
  )
  return { charges, taxRates }
}

export type OrderPricing = {
  currencyCode: string
  taxRounding: TaxRounding
  roundingMode: RoundingMode
}

/**
 * Totals for a set of order lines and charges, under the restaurant's rounding
 * policy.
 *
 * Exported so the guest cart can preview the exact figures checkout will
 * write: both run this one function over the same lines and charges.
 */
export function calculateOrder(
  lines: readonly OrderLine[],
  pricing: OrderPricing,
  charges: readonly OrderCharge[] = []
): CalcResult<OrderCalcItem, OrderCalcCharge> {
  return calculate(
    lines.map((line, index) => ({
      id: String(index),
      price: line.unitPrice,
      quantity: line.quantity,
      // No order path creates line discounts today. The columns and the engine
      // both support them, so this is where they would be threaded through.
      discounts: [],
      taxCalculationType: line.taxCalculationType,
      taxRates: line.taxRates,
      line
    })),
    pricing,
    toCalcCharges(charges)
  )
}

/**
 * The nine money columns an order and an invoice header carry.
 *
 * Always derived from a fresh engine result, never by summing stored lines:
 * that only agrees under the `line` rounding policy.
 */
export function orderHeaderTotals(overall: CalcResult<CalcItem>['overall']) {
  return {
    itemSubtotal: overall.item.subtotal,
    itemTotalDiscount: overall.item.totalDiscount,
    itemTotalTax: overall.item.totalTax,
    chargeSubtotal: overall.charge.subtotal,
    chargeTotalTax: overall.charge.totalTax,
    subTotal: overall.subtotal,
    totalDiscount: overall.item.totalDiscount,
    totalTax: overall.totalTax,
    total: overall.total
  }
}

export type OrderCustomer = {
  name: string
  email?: string | null
  phone?: string | null
  taxNumber?: string | null
  notes?: string | null
}

export type CreateOrderParams = {
  restaurantId: string
  tableId: string
  sessionId: string
  cartId?: string | null
  guestSessionId?: string | null
  source: SalesOrderSource
  customer: OrderCustomer
  pricing: OrderPricing
  lines: readonly OrderLine[]
  /** Charges the order carries on top of its lines, in display order. */
  charges?: readonly OrderCharge[]
  /**
   * Status the order opens in. Orders start `pending`; the sample data
   * generator writes finished ones, and passes the status it wants.
   */
  status?: SalesOrderStatus
  cancellation?: {
    at: Date
    byUserId: string | null
    reason: string | null
  }
  /**
   * Placement instant. Only the sample data generator sets it, to spread orders
   * across past days; a real order is placed now.
   */
  createdAt?: Date
  /** Marks the rows as sample data. See `~/lib/demo-data`. */
  isDemo?: boolean
}

/**
 * Write an order with its lines, add-ons, and per-rate tax rows.
 *
 * Totals come from the engine, so the header and the lines always agree. Lines,
 * add-ons, and tax rows go in as one statement each rather than per line.
 */
export async function createOrder(tx: DbTx, params: CreateOrderParams) {
  const { lines, pricing, customer } = params

  if (!lines.length) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      'An order needs at least one item.'
    )
  }

  const { overall, itemsWithTotal, chargesWithTotal } = calculateOrder(
    lines,
    pricing,
    params.charges
  )
  const timestamps = params.createdAt
    ? { createdAt: params.createdAt, updatedAt: params.createdAt }
    : {}

  // Line ids are minted here rather than read back from `RETURNING`, so an
  // add-on or a tax row names its line explicitly. Pairing them by the position
  // of a multi-row insert's returned rows would put an add-on on the wrong line
  // the day that ordering stops holding.
  const items = itemsWithTotal.map(calc => ({
    id: salesOrderItemsTable.id.defaultFn!() as string,
    calc
  }))

  const [order] = await tx
    .insert(salesOrdersTable)
    .values({
      restaurantId: params.restaurantId,
      tableId: params.tableId,
      sessionId: params.sessionId,
      cartId: params.cartId ?? null,
      guestSessionId: params.guestSessionId ?? null,
      status: params.status,
      source: params.source,
      cancelledAt: params.cancellation?.at ?? null,
      cancelledByUserId: params.cancellation?.byUserId ?? null,
      cancellationReason: params.cancellation?.reason ?? null,
      customerName: customer.name,
      // A field left blank in a form is stored as no value, not as ''.
      customerEmail: customer.email || null,
      customerPhone: customer.phone || null,
      customerTaxNumber: customer.taxNumber || null,
      customerNotes: customer.notes || null,
      currencyCode: pricing.currencyCode,
      taxRounding: pricing.taxRounding,
      roundingMode: pricing.roundingMode,
      ...orderHeaderTotals(overall),
      isDemo: params.isDemo ?? false,
      ...timestamps
    })
    .returning({
      id: salesOrdersTable.id,
      orderNumber: salesOrdersTable.orderNumber,
      total: salesOrdersTable.total
    })

  if (!order) {
    throw new AppError(AppErrorCode.INTERNAL, 'Failed to create order.')
  }

  await tx.insert(salesOrderItemsTable).values(
    items.map(({ id, calc }) => ({
      id,
      salesOrderId: order.id,
      menuItemId: calc.line.menuItemId,
      itemName: calc.line.itemName,
      categoryName: calc.line.categoryName,
      quantity: calc.line.quantity,
      unitPrice: calc.line.unitPrice,
      isTaxable: calc.line.isTaxable,
      taxClassId: calc.line.taxClassId,
      taxCalculationType: calc.taxCalculationType,
      subtotal: calc.subtotal,
      totalDiscount: calc.totalDiscount,
      totalTax: calc.totalTax,
      total: calc.total,
      ...timestamps
    }))
  )

  const addOnRows = items.flatMap(({ id, calc }) =>
    calc.line.addOns.map(addOn => ({
      salesOrderItemId: id,
      addOnId: addOn.addOnId,
      addOnName: addOn.addOnName,
      unitPrice: addOn.unitPrice,
      ...timestamps
    }))
  )
  if (addOnRows.length) {
    await tx.insert(salesOrderItemAddOnsTable).values(addOnRows)
  }

  const taxRows = items.flatMap(({ id, calc }) =>
    calc.taxComponents.map(component => ({
      ...component,
      salesOrderItemId: id,
      ...timestamps
    }))
  )
  if (taxRows.length) {
    await tx.insert(salesOrderItemTaxRatesTable).values(taxRows)
  }

  const written = chargeRows(order.id, chargesWithTotal, timestamps)
  if (written.charges.length) {
    await tx.insert(salesOrderChargesTable).values(written.charges)
  }
  if (written.taxRates.length) {
    await tx.insert(salesOrderChargeTaxRatesTable).values(written.taxRates)
  }

  return {
    ...order,
    chargeSubtotal: overall.charge.subtotal,
    /** Each written line with the id it carries, for callers that invoice it. */
    items: items.map(({ id, calc }) => ({ id, ...calc.line })),
    /** Each written charge with its row id and amount, likewise. */
    charges: chargesWithTotal.map((calc, index) => ({
      id: written.charges[index]!.id,
      ...calc.charge,
      amount: calc.amount
    }))
  }
}

/**
 * Read ordering for an order's lines and their child rows.
 *
 * Postgres returns rows in whatever order suits it unless the query says
 * otherwise, so anything that renders or aggregates these has to name the order
 * it wants. Tax and discount rows carry `sortOrder` for exactly this; lines and
 * add-ons have no such column, so they fall back to when they were written,
 * with the id as a tiebreak so the result is stable across reads.
 */
export const orderedOrderItems = [
  asc(salesOrderItemsTable.createdAt),
  asc(salesOrderItemsTable.id)
]

export const withOrderedOrderItemRows = {
  addOns: {
    orderBy: [
      asc(salesOrderItemAddOnsTable.createdAt),
      asc(salesOrderItemAddOnsTable.id)
    ]
  },
  discounts: { orderBy: [asc(salesOrderItemDiscountsTable.sortOrder)] },
  taxRates: { orderBy: [asc(salesOrderItemTaxRatesTable.sortOrder)] }
}

/** Read ordering for an order's charges and their tax rows. */
export const withOrderedOrderCharges = {
  orderBy: [
    asc(salesOrderChargesTable.sortOrder),
    asc(salesOrderChargesTable.id)
  ],
  with: {
    taxRates: { orderBy: [asc(salesOrderChargeTaxRatesTable.sortOrder)] }
  }
}

/** A stored order line, as `recalculateOrder` reprices it. */
export type StoredOrderLine = {
  id: string
  unitPrice: string
  quantity: number
  discounts: CalcDiscount[]
  taxCalculationType: CalcTaxCalculationType
  taxRates: CalcTaxRate[]
}

/** A charge to keep on the order, with the row it already has, if any. */
export type StoredOrderCharge = OrderCharge & { id?: string }

/**
 * Reprice an order after its lines or charges changed, and write every figure
 * back: line totals and tax rows, charge rows and tax rows, and the header.
 *
 * `lines` are the lines that remain, with their new quantities; the caller has
 * already deleted the removed ones. `charges` is the full set the order keeps:
 * rows with an `id` are updated in place, so an invoice that once linked them
 * still does, rows without one are inserted, and the order's other charge rows
 * are deleted.
 *
 * The caller holds the order row lock and has checked the order can be edited.
 * The header write re-checks `status`, so an order that moved on in between is
 * refused rather than repriced.
 */
export async function recalculateOrder(
  tx: DbTx,
  order: {
    id: string
    status: SalesOrderStatus
    pricing: OrderPricing
  },
  {
    lines,
    charges
  }: {
    lines: readonly StoredOrderLine[]
    charges: readonly StoredOrderCharge[]
  }
) {
  const { overall, itemsWithTotal, chargesWithTotal } = calculate(
    lines.map(line => ({
      id: line.id,
      price: line.unitPrice,
      quantity: line.quantity,
      discounts: line.discounts,
      taxCalculationType: line.taxCalculationType,
      taxRates: line.taxRates
    })),
    order.pricing,
    toCalcCharges(charges)
  )
  const now = new Date()

  for (const calc of itemsWithTotal) {
    await tx
      .update(salesOrderItemsTable)
      .set({
        quantity: calc.quantity,
        subtotal: calc.subtotal,
        totalDiscount: calc.totalDiscount,
        totalTax: calc.totalTax,
        total: calc.total,
        updatedAt: now
      })
      .where(eq(salesOrderItemsTable.id, calc.id))
  }
  if (itemsWithTotal.length) {
    await tx.delete(salesOrderItemTaxRatesTable).where(
      inArray(
        salesOrderItemTaxRatesTable.salesOrderItemId,
        itemsWithTotal.map(calc => calc.id)
      )
    )
  }
  const lineTaxRows = itemsWithTotal.flatMap(calc =>
    calc.taxComponents.map(component => ({
      ...component,
      salesOrderItemId: calc.id
    }))
  )
  if (lineTaxRows.length) {
    await tx.insert(salesOrderItemTaxRatesTable).values(lineTaxRows)
  }

  const keptIds = charges.flatMap(charge => (charge.id ? [charge.id] : []))
  await tx
    .delete(salesOrderChargesTable)
    .where(
      and(
        eq(salesOrderChargesTable.salesOrderId, order.id),
        keptIds.length
          ? notInArray(salesOrderChargesTable.id, keptIds)
          : undefined
      )
    )
  if (keptIds.length) {
    await tx
      .delete(salesOrderChargeTaxRatesTable)
      .where(inArray(salesOrderChargeTaxRatesTable.salesOrderChargeId, keptIds))
  }

  const fresh = chargeRows(order.id, chargesWithTotal)
  const inserts: typeof fresh.charges = []
  for (const [index, row] of fresh.charges.entries()) {
    const existingId = charges[index]!.id
    if (!existingId) {
      inserts.push(row)
      continue
    }
    // Keep the row id, so the tax rows and any invoice link point at it.
    const { id: mintedId, ...values } = row
    await tx
      .update(salesOrderChargesTable)
      .set({ ...values, updatedAt: now })
      .where(eq(salesOrderChargesTable.id, existingId))
    for (const taxRow of fresh.taxRates) {
      if (taxRow.salesOrderChargeId === mintedId) {
        taxRow.salesOrderChargeId = existingId
      }
    }
  }
  if (inserts.length) {
    await tx.insert(salesOrderChargesTable).values(inserts)
  }
  if (fresh.taxRates.length) {
    await tx.insert(salesOrderChargeTaxRatesTable).values(fresh.taxRates)
  }

  const [header] = await tx
    .update(salesOrdersTable)
    .set({ ...orderHeaderTotals(overall), updatedAt: now })
    .where(
      and(
        eq(salesOrdersTable.id, order.id),
        eq(salesOrdersTable.status, order.status)
      )
    )
    .returning({ id: salesOrdersTable.id })

  if (!header) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      "This order's status changed. Refresh and try again."
    )
  }
}
