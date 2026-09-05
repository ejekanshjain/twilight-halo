import 'server-only'

import { and, count, eq, gte, lt } from 'drizzle-orm'
import { db } from '~/db'
import { salesOrdersTable } from '~/db/schema'
import { bucketExpr, pctDelta } from '~/lib/dashboard-metrics'
import type { SalesOrderSource } from '~/lib/sales-order-source'
import {
  averageAmount,
  sumOf,
  toNumber,
  zeroFillRows,
  type ReportContext
} from './context'

/** One bucket of completed-order sales, at the report's granularity. */
export type SalesRow = {
  bucket: string
  orders: number
  gross: number
  discounts: number
  tax: number
  net: number
}

export type SalesReport = {
  totals: {
    orders: number
    cancelledOrders: number
    gross: number
    discounts: number
    tax: number
    net: number
    averageOrderValue: number
  }
  deltas: {
    net: number | null
    orders: number | null
  }
  rows: SalesRow[]
  bySource: { source: SalesOrderSource; orders: number; net: number }[]
}

/**
 * Sales from completed orders, by the order's creation instant.
 *
 * Gross is the item subtotal before discounts and tax, net is what the guest
 * owed. Cancelled orders are counted but carry no money, and in-flight orders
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
          gross: sumOf(salesOrdersTable.subTotal),
          discounts: sumOf(salesOrdersTable.totalDiscount),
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
          gross: sumOf(salesOrdersTable.subTotal),
          discounts: sumOf(salesOrdersTable.totalDiscount),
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
    ])

  const orders = totals?.orders ?? 0
  const net = toNumber(totals?.net)

  return {
    totals: {
      orders,
      cancelledOrders: cancelled?.orders ?? 0,
      gross: toNumber(totals?.gross),
      discounts: toNumber(totals?.discounts),
      tax: toNumber(totals?.tax),
      net,
      averageOrderValue: averageAmount(totals?.net, orders, digits)
    },
    deltas: {
      net: pctDelta(net, toNumber(previous?.net)),
      orders: pctDelta(orders, previous?.orders ?? 0)
    },
    rows: zeroFillRows(
      keys,
      seriesRows.map(row => ({
        bucket: row.bucket,
        orders: row.orders,
        gross: toNumber(row.gross),
        discounts: toNumber(row.discounts),
        tax: toNumber(row.tax),
        net: toNumber(row.net)
      })),
      { orders: 0, gross: 0, discounts: 0, tax: 0, net: 0 }
    ),
    bySource: sourceRows.map(row => ({
      source: row.source,
      orders: row.orders,
      net: toNumber(row.net)
    }))
  }
}
