import 'server-only'

import { asc, inArray } from 'drizzle-orm'
import type { db, DbTx } from '~/db'
import {
  salesOrderItemAddOnsTable,
  salesOrderItemDiscountsTable,
  salesOrderItemsTable,
  salesOrderItemTaxRatesTable,
  salesOrdersTable,
  taxRatesTable,
  type roundingModeEnum,
  type salesOrderSourceEnum,
  type salesOrderStatusEnum,
  type taxRoundingEnum
} from '~/db/schema'
import {
  calculate,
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

export type OrderPricing = {
  currencyCode: string
  taxRounding: TaxRounding
  roundingMode: RoundingMode
}

/** Totals for a set of order lines, under the restaurant's rounding policy. */
function calculateOrder(
  lines: readonly OrderLine[],
  pricing: OrderPricing
): CalcResult<OrderCalcItem> {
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
    pricing
  )
}

/**
 * The seven money columns an order header carries.
 *
 * Always derived from a fresh engine result, never by summing stored lines:
 * that only agrees under the `line` rounding policy.
 */
export function orderHeaderTotals(overall: CalcResult<CalcItem>['overall']) {
  return {
    itemSubtotal: overall.item.subtotal,
    itemTotalDiscount: overall.item.totalDiscount,
    itemTotalTax: overall.item.totalTax,
    subTotal: overall.item.subtotal,
    totalDiscount: overall.item.totalDiscount,
    totalTax: overall.item.totalTax,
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

  const { overall, itemsWithTotal } = calculateOrder(lines, pricing)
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
      customerEmail: customer.email ?? null,
      customerPhone: customer.phone ?? null,
      customerTaxNumber: customer.taxNumber ?? null,
      customerNotes: customer.notes ?? null,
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

  return {
    ...order,
    /** Each written line with the id it carries, for callers that invoice it. */
    items: items.map(({ id, calc }) => ({ id, ...calc.line }))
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
