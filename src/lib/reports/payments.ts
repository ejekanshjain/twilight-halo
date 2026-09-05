import 'server-only'

import { and, count, eq, gte, lt, ne, sql } from 'drizzle-orm'
import { db } from '~/db'
import { invoicesTable, paymentRefundsTable, paymentsTable } from '~/db/schema'
import { PAYMENT_METHODS, type PaymentMethod } from '~/lib/billing-domain'
import { bucketExpr, zeroFill } from '~/lib/dashboard-metrics'
import { money, sumMoney } from '~/lib/money'
import {
  sumOf,
  toNumber,
  type ReportContext,
  type SeriesPoint
} from './context'

export type PaymentMethodRow = {
  method: PaymentMethod
  payments: number
  collected: number
  refunds: number
  refunded: number
  net: number
}

export type PaymentsReport = {
  totals: {
    payments: number
    collected: number
    refunds: number
    refunded: number
    net: number
    /** Balance still due on invoices issued in the range. */
    outstanding: number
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
          value: sql<string>`coalesce(sum(greatest(${invoicesTable.total} - ${invoicesTable.amountPaid}, 0)), 0)`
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

  // Sums stay in decimal until the last step: adding binary floats would drift
  // by a cent over a busy month.
  const methodRows = PAYMENT_METHODS.map(method => {
    const payment = byMethod.get(method)
    const refund = refundsByMethod.get(method)
    return {
      method,
      payments: payment?.payments ?? 0,
      collected: payment?.collected ?? '0',
      refunds: refund?.refunds ?? 0,
      refunded: refund?.refunded ?? '0'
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
      collected: collected.toNumber(),
      refunds: methodRows.reduce((sum, row) => sum + row.refunds, 0),
      refunded: refundedTotal.toNumber(),
      net: collected.sub(refundedTotal).toNumber(),
      outstanding: toNumber(outstanding?.value)
    },
    rows: methodRows.map(row => ({
      method: row.method,
      payments: row.payments,
      collected: toNumber(row.collected),
      refunds: row.refunds,
      refunded: toNumber(row.refunded),
      net: money(row.collected).sub(money(row.refunded)).toNumber()
    })),
    series: zeroFill(keys, seriesRows)
  }
}
