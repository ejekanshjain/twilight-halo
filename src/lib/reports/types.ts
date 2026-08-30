/**
 * Report framework domain types.
 *
 * A report is a server-side query (in `./definitions`, looked up by slug in
 * `getReportAction`) plus client-safe metadata (in `./report-meta`). The
 * generic `ReportData` type flows from the action to the shared `ReportPage`
 * shell, which renders every report with the same layout.
 */

import type { ReactNode } from 'react'
import type { Granularity } from '~/lib/dashboard-metrics'

/** A single point on a time-series chart. */
export type SeriesPoint = { date: string; value: number }

/** A labeled value, used for bar/donut breakdowns and legend lists. */
export type BreakdownItem = { label: string; value: number }

/** A KPI card rendered at the top of a report page. */
export type ReportKpi = {
  label: string
  /** Value is a string so the report controls its own formatting (money, count, %). */
  value: string
  /** Optional percentage delta vs the previous period. Null hides the trend. */
  delta?: number | null
  /** Small helper text under the value. */
  hint?: string
}

/** A named stat table, used for tax/discount/payment-method breakdowns. */
export type ReportTable = {
  title: string
  description?: string
  headers: string[]
  rows: ReactNode[][]
}

/** A chart block on a report page. */
export type ReportChart = {
  type: 'area' | 'bars' | 'donut'
  title: string
  description?: string
  data: SeriesPoint[] | BreakdownItem[]
  /** Applies to area/bars charts; default formatter renders the raw number. */
  valueFormatter?: (value: number) => string
}

/**
 * Everything a report page needs to render, produced server-side by the
 * report's definition. KPI cards, a time-series section, a breakdown section,
 * and the CSV export contract.
 */
export type ReportData = {
  canSeeFinancials: boolean
  kpis: ReportKpi[]
  charts: ReportChart[]
  tables: ReportTable[]
  csv: {
    headers: string[]
    rows: (string | number | null)[][]
    /** What the CSV represents, shown as helper copy under the export button. */
    description: string
  }
}

/**
 * Everything a report query receives: the resolved restaurant, the validated
 * date range, the restaurant's timezone + currency, the granularity/bucket keys
 * (from `~/lib/dashboard-metrics`), and the equal-length previous period.
 */
export type ReportQueryContext = {
  restaurantId: string
  from: Date
  to: Date
  timeZone: string
  currencyCode: string
  granularity: Granularity
  keys: string[]
  prev: { from: Date; to: Date }
}
