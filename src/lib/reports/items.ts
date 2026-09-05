import 'server-only'

import { and, countDistinct, desc, eq, gte, lt, sql } from 'drizzle-orm'
import { db } from '~/db'
import { salesOrderItemsTable, salesOrdersTable } from '~/db/schema'
import { MAX_REPORT_ROWS } from '~/lib/constants'
import { sumOf, toNumber, type ReportContext } from './context'

export type ItemRow = {
  name: string
  category: string
  quantity: number
  orders: number
  gross: number
  discounts: number
  net: number
}

export type ItemsReport = {
  totals: {
    quantity: number
    items: number
    net: number
  }
  rows: ItemRow[]
  byCategory: { category: string; quantity: number; net: number }[]
}

/**
 * Inlined as a literal: Postgres treats a bound parameter in SELECT and in
 * GROUP BY as two different expressions and rejects the query.
 */
const UNCATEGORIZED = sql.raw("'Uncategorized'")

/**
 * What sold, from the item lines of completed orders.
 *
 * Lines group by the item and category names captured at order time, so a
 * renamed or deleted menu item still reports under the name the guest saw.
 * The item list is capped at `MAX_REPORT_ROWS`, ordered by net sales.
 */
export async function itemsReport(ctx: ReportContext): Promise<ItemsReport> {
  const { restaurantId, from, to } = ctx

  const inRange = and(
    eq(salesOrdersTable.restaurantId, restaurantId),
    eq(salesOrdersTable.status, 'completed'),
    gte(salesOrdersTable.createdAt, from),
    lt(salesOrdersTable.createdAt, to)
  )
  const category = sql<string>`coalesce(${salesOrderItemsTable.categoryName}, ${UNCATEGORIZED})`
  const quantity = sql<string>`coalesce(sum(${salesOrderItemsTable.quantity}), 0)`

  const [[totals], itemRows, categoryRows] = await Promise.all([
    db
      .select({
        quantity,
        items: countDistinct(salesOrderItemsTable.itemName),
        net: sumOf(salesOrderItemsTable.total)
      })
      .from(salesOrderItemsTable)
      .innerJoin(
        salesOrdersTable,
        eq(salesOrderItemsTable.salesOrderId, salesOrdersTable.id)
      )
      .where(inRange),
    db
      .select({
        name: salesOrderItemsTable.itemName,
        category,
        quantity,
        orders: countDistinct(salesOrderItemsTable.salesOrderId),
        gross: sumOf(salesOrderItemsTable.subtotal),
        discounts: sumOf(salesOrderItemsTable.totalDiscount),
        net: sumOf(salesOrderItemsTable.total)
      })
      .from(salesOrderItemsTable)
      .innerJoin(
        salesOrdersTable,
        eq(salesOrderItemsTable.salesOrderId, salesOrdersTable.id)
      )
      .where(inRange)
      .groupBy(salesOrderItemsTable.itemName, category)
      .orderBy(
        desc(sumOf(salesOrderItemsTable.total)),
        salesOrderItemsTable.itemName
      )
      .limit(MAX_REPORT_ROWS),
    db
      .select({
        category,
        quantity,
        net: sumOf(salesOrderItemsTable.total)
      })
      .from(salesOrderItemsTable)
      .innerJoin(
        salesOrdersTable,
        eq(salesOrderItemsTable.salesOrderId, salesOrdersTable.id)
      )
      .where(inRange)
      .groupBy(category)
      .orderBy(desc(sumOf(salesOrderItemsTable.total)))
  ])

  return {
    totals: {
      quantity: toNumber(totals?.quantity),
      items: totals?.items ?? 0,
      net: toNumber(totals?.net)
    },
    rows: itemRows.map(row => ({
      name: row.name,
      category: row.category,
      quantity: toNumber(row.quantity),
      orders: row.orders,
      gross: toNumber(row.gross),
      discounts: toNumber(row.discounts),
      net: toNumber(row.net)
    })),
    byCategory: categoryRows.map(row => ({
      category: row.category,
      quantity: toNumber(row.quantity),
      net: toNumber(row.net)
    }))
  }
}
