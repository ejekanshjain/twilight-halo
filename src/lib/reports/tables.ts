import 'server-only'

import { and, count, eq, gte, lt } from 'drizzle-orm'
import { db } from '~/db'
import {
  restaurantTableSessionsTable,
  restaurantTablesTable,
  salesOrdersTable
} from '~/db/schema'
import { sumMoney } from '~/lib/money'
import { averageAmount, sumOf, toNumber, type ReportContext } from './context'

export type TableRow = {
  id: string
  name: string
  isActive: boolean
  sessions: number
  orders: number
  net: number
  averageOrderValue: number
}

export type TablesReport = {
  totals: {
    sessions: number
    orders: number
    net: number
  }
  rows: TableRow[]
}

/**
 * How each table performed: sessions started, completed orders, and net sales
 * in the range. Every table appears, including inactive ones with activity,
 * ordered by net sales so the best earners come first.
 */
export async function tablesReport(ctx: ReportContext): Promise<TablesReport> {
  const { restaurantId, from, to, digits } = ctx

  const [tables, sessionRows, orderRows] = await Promise.all([
    db
      .select({
        id: restaurantTablesTable.id,
        name: restaurantTablesTable.name,
        isActive: restaurantTablesTable.isActive
      })
      .from(restaurantTablesTable)
      .where(eq(restaurantTablesTable.restaurantId, restaurantId)),
    db
      .select({
        tableId: restaurantTableSessionsTable.tableId,
        sessions: count()
      })
      .from(restaurantTableSessionsTable)
      .where(
        and(
          eq(restaurantTableSessionsTable.restaurantId, restaurantId),
          gte(restaurantTableSessionsTable.startedAt, from),
          lt(restaurantTableSessionsTable.startedAt, to)
        )
      )
      .groupBy(restaurantTableSessionsTable.tableId),
    db
      .select({
        tableId: salesOrdersTable.tableId,
        orders: count(),
        net: sumOf(salesOrdersTable.total)
      })
      .from(salesOrdersTable)
      .where(
        and(
          eq(salesOrdersTable.restaurantId, restaurantId),
          eq(salesOrdersTable.status, 'completed'),
          gte(salesOrdersTable.createdAt, from),
          lt(salesOrdersTable.createdAt, to)
        )
      )
      .groupBy(salesOrdersTable.tableId)
  ])

  const sessionsByTable = new Map(sessionRows.map(r => [r.tableId, r.sessions]))
  const ordersByTable = new Map(orderRows.map(r => [r.tableId, r]))

  const rows = tables
    .map(table => {
      const orders = ordersByTable.get(table.id)
      return {
        id: table.id,
        name: table.name,
        isActive: table.isActive,
        sessions: sessionsByTable.get(table.id) ?? 0,
        orders: orders?.orders ?? 0,
        net: toNumber(orders?.net),
        averageOrderValue: averageAmount(
          orders?.net,
          orders?.orders ?? 0,
          digits
        )
      }
    })
    .filter(row => row.isActive || row.sessions > 0 || row.orders > 0)
    .sort(
      (a, b) =>
        b.net - a.net || b.orders - a.orders || a.name.localeCompare(b.name)
    )

  return {
    totals: {
      sessions: sessionRows.reduce((sum, row) => sum + row.sessions, 0),
      orders: orderRows.reduce((sum, row) => sum + row.orders, 0),
      net: sumMoney(
        orderRows.map(row => row.net),
        digits
      ).toNumber()
    },
    rows
  }
}
