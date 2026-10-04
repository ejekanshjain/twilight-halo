import 'server-only'

import { and, count, eq, gte, lt, ne, sql } from 'drizzle-orm'
import { db } from '~/db'
import { invoicesTable, paymentRefundsTable, paymentsTable } from '~/db/schema'
import { PAYMENT_METHODS, type PaymentMethod } from '~/lib/billing-domain'
import { bucketExpr } from '~/lib/dashboard-metrics'
import { money, moneyString, sumMoney } from '~/lib/money'
import {
  amount,
  sumOf,
  zeroFillSeries,
  type ReportContext,
  type SeriesPoint
} from './context'

export type PaymentMethodRow = {
  method: PaymentMethod
  payments: number
  collected: string
  refunds: number
  refunded: string
  net: string
}

export type PaymentsReport = {
  totals: {
    payments: number
    collected: string
    refunds: number
    refunded: string
    net: string
    /** Balance still due on invoices issued in the range. Refunds are closed. */
    outstanding: string
  }
  rows: PaymentMethodRow[]
  series: SeriesPoint[]
}

/**
 * Cash flow: money received by payment date and money returned by refund
 * date, both inside the range and split by method.
 *
 * Voided payments never count. A refund is attributed to the method it was
 * returned through, which can differ from the original payment's method.
 */
export async function paymentsReport(
  ctx: ReportContext
): Promise<PaymentsReport> {
  const { restaurantId, from, to, timeZone, granularity, keys, digits } = ctx

  const received = and(
    eq(paymentsTable.restaurantId, restaurantId),
    ne(paymentsTable.status, 'voided'),
    gte(paymentsTable.receivedAt, from),
    lt(paymentsTable.receivedAt, to)
  )
  const refunded = and(
    eq(paymentsTable.restaurantId, restaurantId),
    ne(paymentsTable.status, 'voided'),
    gte(paymentRefundsTable.refundedAt, from),
    lt(paymentRefundsTable.refundedAt, to)
  )
  const bucket = bucketExpr(paymentsTable.receivedAt, granularity, timeZone)

  const [paymentRows, refundRows, [outstanding], seriesRows] =
    await Promise.all([
      db
        .select({
          method: paymentsTable.method,
          payments: count(),
          collected: sumOf(paymentsTable.amount)
        })
        .from(paymentsTable)
        .where(received)
        .groupBy(paymentsTable.method),
      db
        .select({
          method: paymentRefundsTable.method,
          refunds: count(),
          refunded: sumOf(paymentRefundsTable.amount)
        })
        .from(paymentRefundsTable)
        .innerJoin(
          paymentsTable,
          eq(paymentRefundsTable.paymentId, paymentsTable.id)
        )
        .where(refunded)
        .groupBy(paymentRefundsTable.method),
      db
        .select({
          value: sql<string>`coalesce(sum(greatest(${invoicesTable.total} - ${invoicesTable.amountPaid} - ${invoicesTable.amountRefunded}, 0)), 0)`
        })
        .from(invoicesTable)
        .where(
          and(
            eq(invoicesTable.restaurantId, restaurantId),
            eq(invoicesTable.status, 'issued'),
            ne(invoicesTable.settlementStatus, 'paid'),
            gte(invoicesTable.issuedAt, from),
            lt(invoicesTable.issuedAt, to)
          )
        ),
      db
        .select({ bucket, value: sumOf(paymentsTable.amount) })
        .from(paymentsTable)
        .where(received)
        .groupBy(bucket)
    ])

  const byMethod = new Map(paymentRows.map(row => [row.method, row]))
  const refundsByMethod = new Map(refundRows.map(row => [row.method, row]))

  const methodRows = PAYMENT_METHODS.map(method => {
    const payment = byMethod.get(method)
    const refund = refundsByMethod.get(method)
    return {
      method,
      payments: payment?.payments ?? 0,
      collected: amount(payment?.collected, digits),
      refunds: refund?.refunds ?? 0,
      refunded: amount(refund?.refunded, digits)
    }
  }).filter(row => row.payments > 0 || row.refunds > 0)

  const collected = sumMoney(
    methodRows.map(row => row.collected),
    digits
  )
  const refundedTotal = sumMoney(
    methodRows.map(row => row.refunded),
    digits
  )

  return {
    totals: {
      payments: methodRows.reduce((sum, row) => sum + row.payments, 0),
      collected: moneyString(collected, digits),
      refunds: methodRows.reduce((sum, row) => sum + row.refunds, 0),
      refunded: moneyString(refundedTotal, digits),
      net: moneyString(collected.sub(refundedTotal), digits),
      outstanding: amount(outstanding?.value, digits)
    },
    rows: methodRows.map(row => ({
      ...row,
      net: moneyString(money(row.collected).sub(row.refunded), digits)
    })),
    series: zeroFillSeries(keys, seriesRows, digits)
  }
}
