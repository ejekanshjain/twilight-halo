import 'server-only'

import { and, count, desc, eq, gte, lt } from 'drizzle-orm'
import { db } from '~/db'
import { salesOrdersTable } from '~/db/schema'
import { bucketExpr, pctDelta } from '~/lib/dashboard-metrics'
import type { SalesOrderSource } from '~/lib/sales-order-source'
import {
  amount,
  averageAmount,
  moneyDelta,
  sumOf,
  zeroFillRows,
  type ReportContext
} from './context'

/** One bucket of completed-order sales, at the report's granularity. */
export type SalesRow = {
  bucket: string
  orders: number
  gross: string
  discounts: string
  charges: string
  tax: string
  net: string
}

export type SalesReport = {
  totals: {
    orders: number
    cancelledOrders: number
    gross: string
    discounts: string
    charges: string
    tax: string
    net: string
    averageOrderValue: string
  }
  deltas: {
    net: number | null
    orders: number | null
  }
  rows: SalesRow[]
  bySource: { source: SalesOrderSource; orders: number; net: string }[]
}

/**
 * Sales from completed orders, by the order's creation instant.
 *
 * Gross is the item subtotal before discounts and tax, charges are the service
 * charges and fees on top of it, net of their own tax, and net is what the
 * guest owed. Cancelled orders are counted but carry no money, and in-flight orders
 * are left out until they complete, matching the dashboard's revenue figure.
 */
export async function salesReport(ctx: ReportContext): Promise<SalesReport> {
  const { restaurantId, from, to, prev, timeZone, granularity, keys, digits } =
    ctx

  const inRestaurant = eq(salesOrdersTable.restaurantId, restaurantId)
  const completed = eq(salesOrdersTable.status, 'completed')
  const inRange = and(
    inRestaurant,
    completed,
    gte(salesOrdersTable.createdAt, from),
    lt(salesOrdersTable.createdAt, to)
  )
  const inPrevRange = and(
    inRestaurant,
    completed,
    gte(salesOrdersTable.createdAt, prev.from),
    lt(salesOrdersTable.createdAt, prev.to)
  )
  const bucket = bucketExpr(salesOrdersTable.createdAt, granularity, timeZone)

  const [[totals], [previous], [cancelled], seriesRows, sourceRows] =
    await Promise.all([
      db
        .select({
          orders: count(),
          gross: sumOf(salesOrdersTable.itemSubtotal),
          discounts: sumOf(salesOrdersTable.totalDiscount),
          charges: sumOf(salesOrdersTable.chargeSubtotal),
          tax: sumOf(salesOrdersTable.totalTax),
          net: sumOf(salesOrdersTable.total)
        })
        .from(salesOrdersTable)
        .where(inRange),
      db
        .select({ orders: count(), net: sumOf(salesOrdersTable.total) })
        .from(salesOrdersTable)
        .where(inPrevRange),
      db
        .select({ orders: count() })
        .from(salesOrdersTable)
        .where(
          and(
            inRestaurant,
            eq(salesOrdersTable.status, 'cancelled'),
            gte(salesOrdersTable.createdAt, from),
            lt(salesOrdersTable.createdAt, to)
          )
        ),
      db
        .select({
          bucket,
          orders: count(),
          gross: sumOf(salesOrdersTable.itemSubtotal),
          discounts: sumOf(salesOrdersTable.totalDiscount),
          charges: sumOf(salesOrdersTable.chargeSubtotal),
          tax: sumOf(salesOrdersTable.totalTax),
          net: sumOf(salesOrdersTable.total)
        })
        .from(salesOrdersTable)
        .where(inRange)
        .groupBy(bucket),
      db
        .select({
          source: salesOrdersTable.source,
          orders: count(),
          net: sumOf(salesOrdersTable.total)
        })
        .from(salesOrdersTable)
        .where(inRange)
        .groupBy(salesOrdersTable.source)
        .orderBy(desc(sumOf(salesOrdersTable.total)))
    ])

  const orders = totals?.orders ?? 0
  const net = amount(totals?.net, digits)
  const zero = amount(0, digits)

  return {
    totals: {
      orders,
      cancelledOrders: cancelled?.orders ?? 0,
      gross: amount(totals?.gross, digits),
      discounts: amount(totals?.discounts, digits),
      charges: amount(totals?.charges, digits),
      tax: amount(totals?.tax, digits),
      net,
      averageOrderValue: averageAmount(totals?.net, orders, digits)
    },
    deltas: {
      net: moneyDelta(net, amount(previous?.net, digits)),
      orders: pctDelta(orders, previous?.orders ?? 0)
    },
    rows: zeroFillRows(
      keys,
      seriesRows.map(row => ({
        bucket: row.bucket,
        orders: row.orders,
        gross: amount(row.gross, digits),
        discounts: amount(row.discounts, digits),
        charges: amount(row.charges, digits),
        tax: amount(row.tax, digits),
        net: amount(row.net, digits)
      })),
      {
        orders: 0,
        gross: zero,
        discounts: zero,
        charges: zero,
        tax: zero,
        net: zero
      }
    ),
    bySource: sourceRows.map(row => ({
      source: row.source,
      orders: row.orders,
      net: amount(row.net, digits)
    }))
  }
}
