import 'server-only'

import { and, count, desc, eq, gte, lt, ne, sql } from 'drizzle-orm'
import { db } from '~/db'
import {
  orderReviewsTable,
  paymentRefundsTable,
  paymentsTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  salesOrderItemTaxRatesTable,
  salesOrderItemsTable,
  salesOrdersTable
} from '~/db/schema'
import { MAX_REPORT_ROWS } from '~/lib/constants'
import {
  bucketExpr,
  pctDelta,
  toNumber,
  zeroFill
} from '~/lib/dashboard-metrics'
import { formatCurrency } from '~/lib/format-currency'
import type { ReportData, ReportQueryContext } from './types'

/**
 * Report queries. Each report is a `ReportDefinition` whose `query` runs the
 * shared dashboard/timeseries helpers and returns a fully-formed `ReportData`
 * (KPI cards, charts, tables, CSV contract). The UI shell renders all of them
 * identically.
 */

const money = (num: string | number, currencyCode: string) =>
  formatCurrency(currencyCode, num)
const num = (n: number) => new Intl.NumberFormat().format(n)

/* ---------------- Sales Summary / P&L ---------------- */

function salesSummaryQuery(ctx: ReportQueryContext): Promise<ReportData> {
  const {
    restaurantId,
    from,
    to,
    timeZone,
    currencyCode,
    granularity,
    keys,
    prev
  } = ctx

  const inRange = and(
    eq(salesOrdersTable.restaurantId, restaurantId),
    gte(salesOrdersTable.createdAt, from),
    lt(salesOrdersTable.createdAt, to)
  )
  const inPrevRange = and(
    eq(salesOrdersTable.restaurantId, restaurantId),
    gte(salesOrdersTable.createdAt, prev.from),
    lt(salesOrdersTable.createdAt, prev.to)
  )
  const completed = eq(salesOrdersTable.status, 'completed')
  const cancelled = eq(salesOrdersTable.status, 'cancelled')

  return (async () => {
    const [
      summaryRow,
      completedRow,
      cancelledRow,
      prevSummaryRow,
      grossTrendRows,
      netTrendRows,
      taxTrendRows,
      ordersTrendRows,
      orderRows
    ] = await Promise.all([
      db
        .select({
          grossSales: sql<string>`coalesce(sum(${salesOrdersTable.subTotal}), 0)`,
          discounts: sql<string>`coalesce(sum(${salesOrdersTable.totalDiscount}), 0)`,
          tax: sql<string>`coalesce(sum(${salesOrdersTable.totalTax}), 0)`,
          netSales: sql<string>`coalesce(sum(${salesOrdersTable.total}), 0)`
        })
        .from(salesOrdersTable)
        .where(inRange),
      db
        .select({
          revenue: sql<string>`coalesce(sum(${salesOrdersTable.total}), 0)`,
          orders: count()
        })
        .from(salesOrdersTable)
        .where(and(inRange, completed)),
      db
        .select({
          revenue: sql<string>`coalesce(sum(${salesOrdersTable.total}), 0)`,
          orders: count()
        })
        .from(salesOrdersTable)
        .where(and(inRange, cancelled)),
      db
        .select({
          grossSales: sql<string>`coalesce(sum(${salesOrdersTable.subTotal}), 0)`,
          netSales: sql<string>`coalesce(sum(${salesOrdersTable.total}), 0)`
        })
        .from(salesOrdersTable)
        .where(inPrevRange),
      db
        .select({
          bucket: bucketExpr(salesOrdersTable.createdAt, granularity, timeZone),
          value: sql<string>`coalesce(sum(${salesOrdersTable.subTotal}), 0)`
        })
        .from(salesOrdersTable)
        .where(inRange)
        .groupBy(bucketExpr(salesOrdersTable.createdAt, granularity, timeZone)),
      db
        .select({
          bucket: bucketExpr(salesOrdersTable.createdAt, granularity, timeZone),
          value: sql<string>`coalesce(sum(${salesOrdersTable.total}), 0)`
        })
        .from(salesOrdersTable)
        .where(inRange)
        .groupBy(bucketExpr(salesOrdersTable.createdAt, granularity, timeZone)),
      db
        .select({
          bucket: bucketExpr(salesOrdersTable.createdAt, granularity, timeZone),
          value: sql<string>`coalesce(sum(${salesOrdersTable.totalTax}), 0)`
        })
        .from(salesOrdersTable)
        .where(inRange)
        .groupBy(bucketExpr(salesOrdersTable.createdAt, granularity, timeZone)),
      db
        .select({
          bucket: bucketExpr(salesOrdersTable.createdAt, granularity, timeZone),
          value: count()
        })
        .from(salesOrdersTable)
        .where(inRange)
        .groupBy(bucketExpr(salesOrdersTable.createdAt, granularity, timeZone)),
      db
        .select({
          orderNumber: salesOrdersTable.orderNumber,
          status: salesOrdersTable.status,
          createdAt: salesOrdersTable.createdAt,
          customerName: salesOrdersTable.customerName,
          customerPhone: salesOrdersTable.customerPhone,
          itemSubtotal: salesOrdersTable.itemSubtotal,
          totalDiscount: salesOrdersTable.totalDiscount,
          totalTax: salesOrdersTable.totalTax,
          subTotal: salesOrdersTable.subTotal,
          total: salesOrdersTable.total,
          cancelledAt: salesOrdersTable.cancelledAt,
          cancellationReason: salesOrdersTable.cancellationReason,
          tableName: restaurantTablesTable.name
        })
        .from(salesOrdersTable)
        .leftJoin(
          restaurantTablesTable,
          eq(salesOrdersTable.tableId, restaurantTablesTable.id)
        )
        .where(inRange)
        .orderBy(desc(salesOrdersTable.createdAt))
        .limit(MAX_REPORT_ROWS)
    ])

    const grossSales = toNumber(summaryRow[0]?.grossSales)
    const discounts = toNumber(summaryRow[0]?.discounts)
    const tax = toNumber(summaryRow[0]?.tax)
    const netSales = toNumber(summaryRow[0]?.netSales)
    const completedRevenue = toNumber(completedRow[0]?.revenue)
    const completedOrders = completedRow[0]?.orders ?? 0
    const cancelledRevenue = toNumber(cancelledRow[0]?.revenue)
    const previousGrossSales = toNumber(prevSummaryRow[0]?.grossSales)
    const previousNetSales = toNumber(prevSummaryRow[0]?.netSales)

    const m = (v: number) => money(v, currencyCode)

    return {
      canSeeFinancials: true,
      kpis: [
        {
          label: 'Gross sales',
          value: m(grossSales),
          delta: pctDelta(grossSales, previousGrossSales),
          hint: 'before discounts and tax'
        },
        {
          label: 'Discounts',
          value: m(discounts),
          hint: 'total discounts applied'
        },
        { label: 'Tax collected', value: m(tax), hint: 'total tax charged' },
        {
          label: 'Net sales',
          value: m(netSales),
          delta: pctDelta(netSales, previousNetSales),
          hint: 'after discounts and tax'
        },
        {
          label: 'Completed revenue',
          value: m(completedRevenue),
          hint: 'completed orders'
        },
        {
          label: 'Avg order value',
          value: m(
            completedOrders > 0 ? completedRevenue / completedOrders : 0
          ),
          hint: 'completed orders'
        },
        {
          label: 'Cancelled revenue',
          value: m(cancelledRevenue),
          hint: 'cancelled orders'
        },
        {
          label: 'Completed orders',
          value: num(completedOrders),
          hint: 'completed orders'
        }
      ],
      charts: [
        {
          type: 'area',
          title: 'Net sales over time',
          description: 'After discounts and tax',
          data: zeroFill(keys, netTrendRows),
          valueFormatter: v => m(v)
        },
        {
          type: 'area',
          title: 'Gross sales over time',
          description: 'Before discounts and tax',
          data: zeroFill(keys, grossTrendRows),
          valueFormatter: v => m(v)
        },
        {
          type: 'area',
          title: 'Tax over time',
          description: 'Tax charged per period',
          data: zeroFill(keys, taxTrendRows),
          valueFormatter: v => m(v)
        },
        {
          type: 'area',
          title: 'Orders over time',
          description: 'Orders placed per period',
          data: zeroFill(keys, ordersTrendRows)
        }
      ],
      tables: [],
      csv: {
        headers: [
          'Order #',
          'Status',
          'Date',
          'Customer',
          'Phone',
          'Table',
          'Subtotal',
          'Discount',
          'Tax',
          'Total'
        ],
        rows: orderRows.map(r => [
          r.orderNumber,
          r.status,
          r.createdAt.toISOString(),
          r.customerName,
          r.customerPhone,
          r.tableName,
          toNumber(r.subTotal),
          toNumber(r.totalDiscount),
          toNumber(r.totalTax),
          toNumber(r.total)
        ]),
        description: `Exports up to ${num(MAX_REPORT_ROWS)} most recent orders for this period`
      }
    }
  })()
}

/* ---------------- Sales Tax (GST) Report ---------------- */

function gstQuery(ctx: ReportQueryContext): Promise<ReportData> {
  const { restaurantId, from, to, timeZone, currencyCode, granularity, keys } =
    ctx

  const inRange = and(
    eq(salesOrdersTable.restaurantId, restaurantId),
    gte(salesOrdersTable.createdAt, from),
    lt(salesOrdersTable.createdAt, to)
  )
  const completed = eq(salesOrdersTable.status, 'completed')

  return (async () => {
    const [summaryRow, taxTrendRows, taxByRateRows, orderRows] =
      await Promise.all([
        db
          .select({
            taxable: sql<string>`coalesce(sum(${salesOrderItemsTable.subtotal}), 0)`,
            tax: sql<string>`coalesce(sum(${salesOrdersTable.totalTax}), 0)`
          })
          .from(salesOrderItemsTable)
          .innerJoin(
            salesOrdersTable,
            eq(salesOrderItemsTable.salesOrderId, salesOrdersTable.id)
          )
          .where(inRange),
        db
          .select({
            bucket: bucketExpr(
              salesOrdersTable.createdAt,
              granularity,
              timeZone
            ),
            value: sql<string>`coalesce(sum(${salesOrdersTable.totalTax}), 0)`
          })
          .from(salesOrdersTable)
          .where(and(inRange, completed))
          .groupBy(
            bucketExpr(salesOrdersTable.createdAt, granularity, timeZone)
          ),
        db
          .select({
            rate: salesOrderItemTaxRatesTable.rate,
            name: salesOrderItemTaxRatesTable.name,
            taxable: sql<string>`coalesce(sum(${salesOrderItemsTable.subtotal}), 0)`,
            count: count()
          })
          .from(salesOrderItemTaxRatesTable)
          .innerJoin(
            salesOrderItemsTable,
            eq(
              salesOrderItemTaxRatesTable.salesOrderItemId,
              salesOrderItemsTable.id
            )
          )
          .innerJoin(
            salesOrdersTable,
            eq(salesOrderItemsTable.salesOrderId, salesOrdersTable.id)
          )
          .where(inRange)
          .groupBy(
            salesOrderItemTaxRatesTable.rate,
            salesOrderItemTaxRatesTable.name
          ),
        db
          .select({
            orderNumber: salesOrdersTable.orderNumber,
            status: salesOrdersTable.status,
            createdAt: salesOrdersTable.createdAt,
            customerName: salesOrdersTable.customerName,
            customerTaxNumber: salesOrdersTable.customerTaxNumber,
            itemSubtotal: salesOrderItemsTable.subtotal,
            totalTax: salesOrderItemsTable.totalTax
          })
          .from(salesOrdersTable)
          .leftJoin(
            salesOrderItemsTable,
            eq(salesOrderItemsTable.salesOrderId, salesOrdersTable.id)
          )
          .where(inRange)
          .orderBy(desc(salesOrdersTable.createdAt))
          .limit(MAX_REPORT_ROWS)
      ])

    const taxable = toNumber(summaryRow[0]?.taxable)
    const tax = toNumber(summaryRow[0]?.tax)
    const m = (v: number) => money(v, currencyCode)

    return {
      canSeeFinancials: true,
      kpis: [
        {
          label: 'Taxable sales',
          value: m(taxable),
          hint: 'gross taxable value'
        },
        { label: 'Tax charged', value: m(tax), hint: 'total tax on sales' },
        {
          label: 'Effective tax rate',
          value: taxable > 0 ? `${((tax / taxable) * 100).toFixed(2)}%` : '0%',
          hint: 'tax ÷ taxable sales'
        },
        {
          label: 'Tax lines',
          value: num(taxByRateRows.reduce((s, r) => s + r.count, 0)),
          hint: 'item tax entries'
        }
      ],
      charts: [
        {
          type: 'area',
          title: 'Tax over time',
          description: 'Tax charged per period (completed orders)',
          data: zeroFill(keys, taxTrendRows),
          valueFormatter: v => m(v)
        },
        {
          type: 'bars',
          title: 'Tax by rate',
          description: 'Nominal tax on the taxable base, by rate',
          data: taxByRateRows.map(r => ({
            label: `${toNumber(r.rate)}% (${r.name})`,
            value: toNumber(r.taxable) * (toNumber(r.rate) / 100)
          })),
          valueFormatter: v => m(v)
        }
      ],
      tables: [
        {
          title: 'Tax by rate',
          description: 'Nominal tax on the taxable base, by rate',
          headers: ['Rate', 'Tax name', 'Taxable value', 'Tax', 'Line items'],
          rows: taxByRateRows.map(r => [
            `${toNumber(r.rate)}%`,
            r.name,
            m(toNumber(r.taxable)),
            m(toNumber(r.taxable) * (toNumber(r.rate) / 100)),
            num(r.count)
          ])
        }
      ],
      csv: {
        headers: [
          'Order #',
          'Status',
          'Date',
          'Customer',
          'Customer tax #',
          'Taxable',
          'Tax'
        ],
        rows: orderRows.map(r => [
          r.orderNumber,
          r.status,
          r.createdAt.toISOString(),
          r.customerName,
          r.customerTaxNumber,
          toNumber(r.itemSubtotal),
          toNumber(r.totalTax)
        ]),
        description: `Exports up to ${num(MAX_REPORT_ROWS)} most recent order lines for this period`
      }
    }
  })()
}

/* ---------------- Payment Methods Report ---------------- */

function paymentMethodsQuery(ctx: ReportQueryContext): Promise<ReportData> {
  const { restaurantId, from, to, currencyCode } = ctx

  const inRange = and(
    eq(paymentsTable.restaurantId, restaurantId),
    ne(paymentsTable.status, 'voided'),
    gte(paymentsTable.receivedAt, from),
    lt(paymentsTable.receivedAt, to)
  )

  return (async () => {
    const [summaryRow, methodRows, refundsRow] = await Promise.all([
      db
        .select({
          amount: sql<string>`coalesce(sum(${paymentsTable.amount} - ${paymentsTable.refundedAmount}), 0)`,
          count: count()
        })
        .from(paymentsTable)
        .where(inRange),
      db
        .select({
          method: paymentsTable.method,
          amount: sql<string>`coalesce(sum(${paymentsTable.amount} - ${paymentsTable.refundedAmount}), 0)`,
          count: count()
        })
        .from(paymentsTable)
        .where(inRange)
        .groupBy(paymentsTable.method),
      db
        .select({
          amount: sql<string>`coalesce(sum(${paymentsTable.refundedAmount}), 0)`
        })
        .from(paymentsTable)
        .where(inRange)
    ])

    const total = toNumber(summaryRow[0]?.amount)
    const totalCount = summaryRow[0]?.count ?? 0
    const refunds = toNumber(refundsRow[0]?.amount)
    const m = (v: number) => money(v, currencyCode)
    const pretty = (s: string) =>
      s.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())

    return {
      canSeeFinancials: true,
      kpis: [
        { label: 'Payments received', value: m(total), hint: 'net of refunds' },
        {
          label: 'Payment count',
          value: num(totalCount),
          hint: 'settled payments'
        },
        {
          label: 'Avg payment',
          value: m(totalCount > 0 ? total / totalCount : 0),
          hint: 'per settled payment'
        },
        { label: 'Refunds', value: m(refunds), hint: 'refunded amount' }
      ],
      charts: [
        {
          type: 'donut',
          title: 'Payments by method',
          description: 'Settled payments, net of refunds',
          data: methodRows.map(r => ({
            label: pretty(r.method),
            value: toNumber(r.amount)
          }))
        }
      ],
      tables: [
        {
          title: 'Payment methods',
          description: 'Settled payments, net of refunds',
          headers: ['Method', 'Amount', 'Count', 'Share'],
          rows: methodRows.map(r => [
            pretty(r.method),
            m(toNumber(r.amount)),
            num(r.count),
            total > 0
              ? `${((toNumber(r.amount) / total) * 100).toFixed(1)}%`
              : '0%'
          ])
        }
      ],
      csv: {
        headers: ['Method', 'Amount', 'Count'],
        rows: methodRows.map(r => [r.method, toNumber(r.amount), r.count]),
        description: 'Payment methods for this period'
      }
    }
  })()
}

/* ---------------- Product Mix / Menu Engineering ---------------- */

function productMixQuery(ctx: ReportQueryContext): Promise<ReportData> {
  const { restaurantId, from, to, currencyCode, keys, granularity, timeZone } =
    ctx

  const inRange = and(
    eq(salesOrdersTable.restaurantId, restaurantId),
    gte(salesOrdersTable.createdAt, from),
    lt(salesOrdersTable.createdAt, to)
  )

  return (async () => {
    const [itemRows, categoryRows, trendRows, orderRows] = await Promise.all([
      // Per-item quantity + revenue from the order snapshots.
      db
        .select({
          name: salesOrderItemsTable.itemName,
          category: sql<string>`coalesce(${salesOrderItemsTable.categoryName}, 'Uncategorized')`,
          quantity: sql<string>`coalesce(sum(${salesOrderItemsTable.quantity}), 0)`,
          revenue: sql<string>`coalesce(sum(${salesOrderItemsTable.total}), 0)`,
          orders: count()
        })
        .from(salesOrderItemsTable)
        .innerJoin(
          salesOrdersTable,
          eq(salesOrderItemsTable.salesOrderId, salesOrdersTable.id)
        )
        .where(inRange)
        .groupBy(
          salesOrderItemsTable.itemName,
          salesOrderItemsTable.categoryName
        )
        .orderBy(desc(sql`sum(${salesOrderItemsTable.total})`))
        .limit(50),
      // Revenue by category for a donut.
      db
        .select({
          category: sql<string>`coalesce(${salesOrderItemsTable.categoryName}, 'Uncategorized')`,
          value: sql<string>`coalesce(sum(${salesOrderItemsTable.total}), 0)`
        })
        .from(salesOrderItemsTable)
        .innerJoin(
          salesOrdersTable,
          eq(salesOrderItemsTable.salesOrderId, salesOrdersTable.id)
        )
        .where(inRange)
        .groupBy(salesOrderItemsTable.categoryName)
        .orderBy(desc(sql`sum(${salesOrderItemsTable.total})`))
        .limit(20),
      // Orders trend for context.
      db
        .select({
          bucket: bucketExpr(salesOrdersTable.createdAt, granularity, timeZone),
          value: count()
        })
        .from(salesOrdersTable)
        .where(inRange)
        .groupBy(bucketExpr(salesOrdersTable.createdAt, granularity, timeZone)),
      // Order-level CSV rows.
      db
        .select({
          orderNumber: salesOrdersTable.orderNumber,
          createdAt: salesOrdersTable.createdAt,
          itemName: salesOrderItemsTable.itemName,
          quantity: salesOrderItemsTable.quantity,
          total: salesOrderItemsTable.total
        })
        .from(salesOrdersTable)
        .innerJoin(
          salesOrderItemsTable,
          eq(salesOrderItemsTable.salesOrderId, salesOrdersTable.id)
        )
        .where(inRange)
        .orderBy(desc(salesOrdersTable.createdAt))
        .limit(MAX_REPORT_ROWS)
    ])

    const totalRevenue = itemRows.reduce((s, r) => s + toNumber(r.revenue), 0)
    const totalQty = itemRows.reduce((s, r) => s + toNumber(r.quantity), 0)
    const m = (v: number) => money(v, currencyCode)

    return {
      canSeeFinancials: true,
      kpis: [
        { label: 'Top items', value: num(itemRows.length), hint: 'by revenue' },
        { label: 'Items sold', value: num(totalQty), hint: 'total quantity' },
        {
          label: 'Item revenue',
          value: m(totalRevenue),
          hint: 'from sold items'
        },
        {
          label: 'Avg price',
          value: m(totalQty > 0 ? totalRevenue / totalQty : 0),
          hint: 'revenue ÷ quantity'
        }
      ],
      charts: [
        {
          type: 'bars',
          title: 'Top items by revenue',
          description: 'Best-selling items this period',
          data: itemRows.slice(0, 10).map(r => ({
            label: r.name,
            value: toNumber(r.revenue)
          })),
          valueFormatter: v => m(v)
        },
        {
          type: 'donut',
          title: 'Revenue by category',
          description: 'Category contribution to sales',
          data: categoryRows.map(r => ({
            label: r.category,
            value: toNumber(r.value)
          }))
        },
        {
          type: 'area',
          title: 'Orders over time',
          description: 'Orders placed per period',
          data: zeroFill(keys, trendRows)
        }
      ],
      tables: [
        {
          title: 'Product mix',
          description: 'Quantity and revenue per item',
          headers: ['Item', 'Category', 'Quantity', 'Revenue', 'Orders'],
          rows: itemRows.map(r => [
            r.name,
            r.category,
            num(toNumber(r.quantity)),
            m(toNumber(r.revenue)),
            num(r.orders)
          ])
        }
      ],
      csv: {
        headers: ['Order #', 'Date', 'Item', 'Quantity', 'Line total'],
        rows: orderRows.map(r => [
          r.orderNumber,
          r.createdAt.toISOString(),
          r.itemName,
          toNumber(r.quantity),
          toNumber(r.total)
        ]),
        description: `Exports up to ${num(MAX_REPORT_ROWS)} order lines for this period`
      }
    }
  })()
}

/* ---------------- Table Utilization ---------------- */

function tableUtilizationQuery(ctx: ReportQueryContext): Promise<ReportData> {
  const { restaurantId, from, to, currencyCode } = ctx

  return (async () => {
    const [tableRows, revenueRows] = await Promise.all([
      // Sessions per table within the range (started/ended).
      db
        .select({
          name: restaurantTablesTable.name,
          sessions: count(),
          revenue: sql<string>`coalesce(sum(${salesOrdersTable.total}), 0)`
        })
        .from(restaurantTableSessionsTable)
        .innerJoin(
          restaurantTablesTable,
          eq(restaurantTableSessionsTable.tableId, restaurantTablesTable.id)
        )
        .leftJoin(
          salesOrdersTable,
          and(
            eq(salesOrdersTable.sessionId, restaurantTableSessionsTable.id),
            eq(salesOrdersTable.status, 'completed')
          )
        )
        .where(
          and(
            eq(restaurantTableSessionsTable.restaurantId, restaurantId),
            gte(restaurantTableSessionsTable.startedAt, from),
            lt(restaurantTableSessionsTable.startedAt, to)
          )
        )
        .groupBy(restaurantTablesTable.name)
        .orderBy(desc(sql`count(*)`))
        .limit(50),
      // Revenue by table (from orders, fallback name).
      db
        .select({
          name: sql<string>`coalesce(${restaurantTablesTable.name}, 'No table')`,
          value: sql<string>`coalesce(sum(${salesOrdersTable.total}), 0)`
        })
        .from(salesOrdersTable)
        .leftJoin(
          restaurantTablesTable,
          eq(salesOrdersTable.tableId, restaurantTablesTable.id)
        )
        .where(
          and(
            eq(salesOrdersTable.restaurantId, restaurantId),
            eq(salesOrdersTable.status, 'completed'),
            gte(salesOrdersTable.createdAt, from),
            lt(salesOrdersTable.createdAt, to)
          )
        )
        .groupBy(restaurantTablesTable.name)
        .orderBy(desc(sql`sum(${salesOrdersTable.total})`))
        .limit(20)
    ])

    const totalSessions = tableRows.reduce((s, r) => s + r.sessions, 0)
    const m = (v: number) => money(v, currencyCode)

    return {
      canSeeFinancials: true,
      kpis: [
        {
          label: 'Tables active',
          value: num(tableRows.length),
          hint: 'in this period'
        },
        {
          label: 'Sessions',
          value: num(totalSessions),
          hint: 'dining sessions'
        },
        {
          label: 'Avg sessions/table',
          value: (totalSessions / (tableRows.length || 1)).toFixed(1),
          hint: 'per table'
        },
        {
          label: 'Avg revenue/table',
          value: m(
            revenueRows.reduce((s, r) => s + toNumber(r.value), 0) /
              (tableRows.length || 1)
          ),
          hint: 'per table'
        }
      ],
      charts: [
        {
          type: 'bars',
          title: 'Top tables by sessions',
          description: 'Busiest tables this period',
          data: tableRows.slice(0, 10).map(r => ({
            label: r.name,
            value: r.sessions
          }))
        },
        {
          type: 'bars',
          title: 'Top tables by revenue',
          description: 'Highest-earning tables this period',
          data: revenueRows.slice(0, 10).map(r => ({
            label: r.name,
            value: toNumber(r.value)
          })),
          valueFormatter: v => m(v)
        }
      ],
      tables: [
        {
          title: 'Table utilization',
          description: 'Sessions and revenue per table',
          headers: ['Table', 'Sessions', 'Revenue'],
          rows: tableRows.map(r => [
            r.name,
            num(r.sessions),
            m(toNumber(r.revenue))
          ])
        }
      ],
      csv: {
        headers: ['Table', 'Sessions', 'Revenue'],
        rows: tableRows.map(r => [r.name, r.sessions, toNumber(r.revenue)]),
        description: 'Table utilization for this period'
      }
    }
  })()
}

/* ---------------- Refunds & Voids ---------------- */

function refundsVoidsQuery(ctx: ReportQueryContext): Promise<ReportData> {
  const { restaurantId, from, to, currencyCode } = ctx

  return (async () => {
    const [refundRows, voidRows, cancelledRows] = await Promise.all([
      db
        .select({
          amount: sql<string>`coalesce(sum(${paymentRefundsTable.amount}), 0)`,
          count: count()
        })
        .from(paymentRefundsTable)
        .innerJoin(
          paymentsTable,
          eq(paymentRefundsTable.paymentId, paymentsTable.id)
        )
        .where(
          and(
            eq(paymentsTable.restaurantId, restaurantId),
            gte(paymentRefundsTable.refundedAt, from),
            lt(paymentRefundsTable.refundedAt, to)
          )
        ),
      db
        .select({
          amount: sql<string>`coalesce(sum(${paymentsTable.amount}), 0)`,
          count: count()
        })
        .from(paymentsTable)
        .where(
          and(
            eq(paymentsTable.restaurantId, restaurantId),
            eq(paymentsTable.status, 'voided'),
            gte(paymentsTable.voidedAt, from),
            lt(paymentsTable.voidedAt, to)
          )
        ),
      db
        .select({
          amount: sql<string>`coalesce(sum(${salesOrdersTable.total}), 0)`,
          count: count()
        })
        .from(salesOrdersTable)
        .where(
          and(
            eq(salesOrdersTable.restaurantId, restaurantId),
            eq(salesOrdersTable.status, 'cancelled'),
            gte(salesOrdersTable.cancelledAt, from),
            lt(salesOrdersTable.cancelledAt, to)
          )
        )
    ])

    const refunds = toNumber(refundRows[0]?.amount)
    const voided = toNumber(voidRows[0]?.amount)
    const cancelled = toNumber(cancelledRows[0]?.amount)
    const m = (v: number) => money(v, currencyCode)

    return {
      canSeeFinancials: true,
      kpis: [
        { label: 'Refunds', value: m(refunds), hint: 'money returned' },
        { label: 'Voided payments', value: m(voided), hint: 'voided amount' },
        {
          label: 'Cancelled orders',
          value: m(cancelled),
          hint: 'lost revenue'
        },
        {
          label: 'Total leakage',
          value: m(refunds + voided + cancelled),
          hint: 'refunds + voids + cancellations'
        }
      ],
      charts: [
        {
          type: 'donut',
          title: 'Leakage by type',
          description: 'Refunds, voids, and cancellations',
          data: [
            { label: 'Refunds', value: refunds },
            { label: 'Voided', value: voided },
            { label: 'Cancelled', value: cancelled }
          ]
        }
      ],
      tables: [
        {
          title: 'Refunds',
          description: 'Refunded amounts this period',
          headers: ['Amount', 'Count'],
          rows: [[m(refunds), num(refundRows[0]?.count ?? 0)]]
        },
        {
          title: 'Voided payments',
          description: 'Voided payment amounts this period',
          headers: ['Amount', 'Count'],
          rows: [[m(voided), num(voidRows[0]?.count ?? 0)]]
        },
        {
          title: 'Cancelled orders',
          description: 'Cancelled order amounts this period',
          headers: ['Amount', 'Count'],
          rows: [[m(cancelled), num(cancelledRows[0]?.count ?? 0)]]
        }
      ],
      csv: {
        headers: ['Type', 'Amount', 'Count'],
        rows: [
          ['refunds', refunds, refundRows[0]?.count ?? 0],
          ['voided payments', voided, voidRows[0]?.count ?? 0],
          ['cancelled orders', cancelled, cancelledRows[0]?.count ?? 0]
        ],
        description: 'Refunds, voids, and cancellations for this period'
      }
    }
  })()
}

/* ---------------- Customer Insights ---------------- */

function customerInsightsQuery(ctx: ReportQueryContext): Promise<ReportData> {
  const { restaurantId, from, to, currencyCode } = ctx

  const inRange = and(
    eq(salesOrdersTable.restaurantId, restaurantId),
    gte(salesOrdersTable.createdAt, from),
    lt(salesOrdersTable.createdAt, to)
  )

  return (async () => {
    const [repeatRows, topCustomers, reviewRows] = await Promise.all([
      // Repeat visits: group orders by phone (or email) where present.
      db
        .select({
          customer: salesOrdersTable.customerPhone,
          orders: count()
        })
        .from(salesOrdersTable)
        .where(inRange)
        .groupBy(salesOrdersTable.customerPhone)
        .having(sql`count(*) > 1`)
        .orderBy(desc(sql`count(*)`))
        .limit(20),
      db
        .select({
          customer: salesOrdersTable.customerPhone,
          spend: sql<string>`coalesce(sum(${salesOrdersTable.total}), 0)`,
          orders: count()
        })
        .from(salesOrdersTable)
        .where(inRange)
        .groupBy(salesOrdersTable.customerPhone)
        .orderBy(desc(sql`sum(${salesOrdersTable.total})`))
        .limit(20),
      db
        .select({
          average: sql<string>`coalesce(avg(${orderReviewsTable.rating}), 0)`,
          count: count()
        })
        .from(orderReviewsTable)
        .where(
          and(
            eq(orderReviewsTable.restaurantId, restaurantId),
            gte(orderReviewsTable.createdAt, from),
            lt(orderReviewsTable.createdAt, to)
          )
        )
    ])

    const totalOrders = repeatRows.reduce((s, r) => s + r.orders, 0)
    const repeatCount = repeatRows.length
    const m = (v: number) => money(v, currencyCode)
    const avgRating = toNumber(reviewRows[0]?.average)
    const ratingCount = reviewRows[0]?.count ?? 0

    return {
      canSeeFinancials: true,
      kpis: [
        {
          label: 'Repeat customers',
          value: num(repeatCount),
          hint: '2+ visits'
        },
        {
          label: 'Avg rating',
          value: ratingCount > 0 ? `${avgRating.toFixed(1)} / 5` : '—',
          hint:
            ratingCount > 0 ? `${num(ratingCount)} reviews` : 'no reviews yet'
        },
        {
          label: 'Total repeat orders',
          value: num(totalOrders),
          hint: 'from repeat customers'
        },
        {
          label: 'Top customer spend',
          value: m(topCustomers[0] ? toNumber(topCustomers[0].spend) : 0),
          hint: 'highest single customer'
        }
      ],
      charts: [
        {
          type: 'bars',
          title: 'Top customers by spend',
          description: 'Highest-spending customers this period',
          data: topCustomers.slice(0, 10).map(r => ({
            label: r.customer || 'Guest',
            value: toNumber(r.spend)
          })),
          valueFormatter: v => m(v)
        },
        {
          type: 'bars',
          title: 'Most frequent customers',
          description: 'Customers with the most orders',
          data: repeatRows.slice(0, 10).map(r => ({
            label: r.customer || 'Guest',
            value: r.orders
          }))
        }
      ],
      tables: [
        {
          title: 'Top customers',
          description: 'By total spend this period',
          headers: ['Customer', 'Orders', 'Spend'],
          rows: topCustomers.map(r => [
            r.customer || 'Guest',
            num(r.orders),
            m(toNumber(r.spend))
          ])
        }
      ],
      csv: {
        headers: ['Customer', 'Orders', 'Spend'],
        rows: topCustomers.map(r => [r.customer, r.orders, toNumber(r.spend)]),
        description: 'Top customers for this period'
      }
    }
  })()
}

/**
 * Server-side query for each report, keyed by slug. `getReportAction` looks up
 * the query here; the client-safe report metadata lives in `./report-meta`.
 */
export const reportQueryBySlug: Record<
  string,
  (ctx: ReportQueryContext) => Promise<ReportData>
> = {
  'sales-summary': salesSummaryQuery,
  gst: gstQuery,
  'payment-methods': paymentMethodsQuery,
  'product-mix': productMixQuery,
  'table-utilization': tableUtilizationQuery,
  'refunds-voids': refundsVoidsQuery,
  'customer-insights': customerInsightsQuery
}
