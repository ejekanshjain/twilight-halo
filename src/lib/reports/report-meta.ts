/**
 * Client-safe report metadata.
 *
 * This module carries no DB/server imports, so it can be imported from both
 * server components (the reports index, the [slug] page) and client components
 * (the shared report page shell). The server-only report queries live in
 * `./definitions` and are looked up by slug inside `getReportAction`.
 */

export type ReportMeta = {
  slug: string
  title: string
  description: string
}

export const reportMetas: ReportMeta[] = [
  {
    slug: 'sales-summary',
    title: 'Sales Summary',
    description: 'Gross sales, discounts, tax, and net revenue for the period.'
  },
  {
    slug: 'gst',
    title: 'Sales Tax (GST)',
    description: 'Taxable sales, tax charged, and a breakdown by rate.'
  },
  {
    slug: 'payment-methods',
    title: 'Payment Methods',
    description: 'Settled payments split by method, net of refunds.'
  },
  {
    slug: 'product-mix',
    title: 'Product Mix',
    description: 'Item and category performance to guide menu engineering.'
  },
  {
    slug: 'table-utilization',
    title: 'Table Utilization',
    description: 'Sessions and revenue per table to plan capacity.'
  },
  {
    slug: 'refunds-voids',
    title: 'Refunds & Voids',
    description: 'Money lost to refunds, voids, and cancelled orders.'
  },
  {
    slug: 'customer-insights',
    title: 'Customer Insights',
    description: 'Repeat customers, top spenders, and ratings.'
  }
]

export const reportMetaBySlug = new Map(
  reportMetas.map(report => [report.slug, report])
)

export const reportSlugs = reportMetas.map(report => report.slug)
