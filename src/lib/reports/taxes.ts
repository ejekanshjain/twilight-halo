import 'server-only'

import { and, count, countDistinct, eq, gte, lt, sql } from 'drizzle-orm'
import { db } from '~/db'
import {
  invoiceChargesTable,
  invoiceItemsTable,
  invoicesTable,
  invoiceTaxSummaryTable
} from '~/db/schema'
import { bucketExpr } from '~/lib/dashboard-metrics'
import { money, moneyString } from '~/lib/money'
import {
  amount,
  sumOf,
  toNumber,
  zeroFillSeries,
  type ReportContext,
  type SeriesPoint
} from './context'

export type TaxRateRow = {
  name: string
  /** Percentage, such as 2.5 for CGST at 2.5%. */
  rate: number
  invoices: number
  taxable: string
  tax: string
}

export type TaxesReport = {
  totals: {
    invoices: number
    invoiced: string
    taxableSales: string
    nonTaxableSales: string
    tax: string
  }
  rows: TaxRateRow[]
  series: SeriesPoint[]
}

/**
 * Tax collected, from issued invoices by their issue instant.
 *
 * Per-rate rows come from `invoice_tax_summary`, the table each invoice
 * prints, so they are exact under both rounding policies. Voided invoices
 * are excluded.
 *
 * Non-taxable sales sum the lines and charges that carry no tax, which is
 * exact. Taxable
 * sales are the invoiced total minus the header tax minus that, rather than a
 * sum of line nets: under `invoice` rounding an inclusive line's tax is
 * informational and its net can differ from the header by a minor unit. This
 * way `taxableSales + nonTaxableSales + tax` equals the invoiced total.
 */
export async function taxesReport(ctx: ReportContext): Promise<TaxesReport> {
  const { restaurantId, from, to, timeZone, granularity, keys, digits } = ctx

  const issuedInRange = and(
    eq(invoicesTable.restaurantId, restaurantId),
    eq(invoicesTable.status, 'issued'),
    gte(invoicesTable.issuedAt, from),
    lt(invoicesTable.issuedAt, to)
  )
  const bucket = bucketExpr(invoicesTable.issuedAt, granularity, timeZone)

  const [[totals], [lines], [charges], rateRows, seriesRows] =
    await Promise.all([
      db
        .select({
          invoices: count(),
          invoiced: sumOf(invoicesTable.total),
          tax: sumOf(invoicesTable.totalTax)
        })
        .from(invoicesTable)
        .where(issuedInRange),
      db
        .select({
          nonTaxable: sql<string>`coalesce(sum(case when ${invoiceItemsTable.isTaxable} then 0 else ${invoiceItemsTable.total} end), 0)`
        })
        .from(invoiceItemsTable)
        .innerJoin(
          invoicesTable,
          eq(invoiceItemsTable.invoiceId, invoicesTable.id)
        )
        .where(issuedInRange),
      db
        .select({
          nonTaxable: sql<string>`coalesce(sum(case when ${invoiceChargesTable.isTaxable} then 0 else ${invoiceChargesTable.total} end), 0)`
        })
        .from(invoiceChargesTable)
        .innerJoin(
          invoicesTable,
          eq(invoiceChargesTable.invoiceId, invoicesTable.id)
        )
        .where(issuedInRange),
      db
        .select({
          name: invoiceTaxSummaryTable.name,
          rate: invoiceTaxSummaryTable.rate,
          invoices: countDistinct(invoiceTaxSummaryTable.invoiceId),
          taxable: sumOf(invoiceTaxSummaryTable.taxable),
          tax: sumOf(invoiceTaxSummaryTable.amount)
        })
        .from(invoiceTaxSummaryTable)
        .innerJoin(
          invoicesTable,
          eq(invoiceTaxSummaryTable.invoiceId, invoicesTable.id)
        )
        .where(issuedInRange)
        .groupBy(invoiceTaxSummaryTable.name, invoiceTaxSummaryTable.rate)
        .orderBy(invoiceTaxSummaryTable.name, invoiceTaxSummaryTable.rate),
      db
        .select({ bucket, value: sumOf(invoicesTable.totalTax) })
        .from(invoicesTable)
        .where(issuedInRange)
        .groupBy(bucket)
    ])

  const invoiced = amount(totals?.invoiced, digits)
  const tax = amount(totals?.tax, digits)
  const nonTaxableSales = moneyString(
    money(amount(lines?.nonTaxable, digits)).add(
      amount(charges?.nonTaxable, digits)
    ),
    digits
  )
  const taxableSales = moneyString(
    money(invoiced).sub(tax).sub(nonTaxableSales),
    digits
  )

  return {
    totals: {
      invoices: totals?.invoices ?? 0,
      invoiced,
      taxableSales,
      nonTaxableSales,
      tax
    },
    rows: rateRows.map(row => ({
      name: row.name,
      rate: toNumber(row.rate),
      invoices: row.invoices,
      taxable: amount(row.taxable, digits),
      tax: amount(row.tax, digits)
    })),
    series: zeroFillSeries(keys, seriesRows, digits)
  }
}
