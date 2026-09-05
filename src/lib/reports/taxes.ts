import 'server-only'

import { and, countDistinct, eq, gte, lt, sql } from 'drizzle-orm'
import { db } from '~/db'
import {
  invoiceItemsTable,
  invoicesTable,
  invoiceTaxSummaryTable
} from '~/db/schema'
import { bucketExpr, zeroFill } from '~/lib/dashboard-metrics'
import {
  sumOf,
  toNumber,
  type ReportContext,
  type SeriesPoint
} from './context'

export type TaxRateRow = {
  name: string
  /** Percentage, such as 2.5 for CGST at 2.5%. */
  rate: number
  invoices: number
  taxable: number
  tax: number
}

export type TaxesReport = {
  totals: {
    invoices: number
    invoiced: number
    taxableSales: number
    nonTaxableSales: number
    tax: number
  }
  rows: TaxRateRow[]
  series: SeriesPoint[]
}

/**
 * Tax collected, from issued invoices by their issue instant.
 *
 * Per-rate rows come from `invoice_tax_summary`, the table each invoice
 * prints, so they are exact under both rounding policies. Voided invoices
 * are excluded. Taxable and non-taxable sales are item totals net of tax, so
 * `taxableSales + nonTaxableSales + tax` equals the invoiced total.
 */
export async function taxesReport(ctx: ReportContext): Promise<TaxesReport> {
  const { restaurantId, from, to, timeZone, granularity, keys } = ctx

  const issuedInRange = and(
    eq(invoicesTable.restaurantId, restaurantId),
    eq(invoicesTable.status, 'issued'),
    gte(invoicesTable.issuedAt, from),
    lt(invoicesTable.issuedAt, to)
  )
  const bucket = bucketExpr(invoicesTable.issuedAt, granularity, timeZone)
  const netOfTax = sql`${invoiceItemsTable.total} - ${invoiceItemsTable.totalTax}`

  const [[totals], [sales], rateRows, seriesRows] = await Promise.all([
    db
      .select({
        invoices: countDistinct(invoicesTable.id),
        invoiced: sumOf(invoicesTable.total),
        tax: sumOf(invoicesTable.totalTax)
      })
      .from(invoicesTable)
      .where(issuedInRange),
    db
      .select({
        taxable: sql<string>`coalesce(sum(case when ${invoiceItemsTable.isTaxable} then ${netOfTax} else 0 end), 0)`,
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

  return {
    totals: {
      invoices: totals?.invoices ?? 0,
      invoiced: toNumber(totals?.invoiced),
      taxableSales: toNumber(sales?.taxable),
      nonTaxableSales: toNumber(sales?.nonTaxable),
      tax: toNumber(totals?.tax)
    },
    rows: rateRows.map(row => ({
      name: row.name,
      rate: toNumber(row.rate),
      invoices: row.invoices,
      taxable: toNumber(row.taxable),
      tax: toNumber(row.tax)
    })),
    series: zeroFill(keys, seriesRows)
  }
}
