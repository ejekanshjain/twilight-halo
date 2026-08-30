'use client'

import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import type { ReportMeta } from '~/lib/reports/report-meta'
import { ReportPage as ReportShell } from '~/lib/reports/ui-shell'
import { useReportData } from '~/lib/reports/use-report-data'

/**
 * Generic report page. Binds a report's metadata to the shared data hook and
 * the shared UI shell, so every report gets the same header, KPI grid, charts,
 * tables, date-range picker, back link, and CSV export with zero per-report
 * UI code.
 */
export function ReportPage({ report }: { report: ReportMeta }) {
  const { data, isLoading, fromISO, toISO, timezone, restaurantId } =
    useReportData(report.slug)
  return (
    <div className="flex flex-col gap-4">
      <Link
        href={`/app/${restaurantId}/reports`}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" />
        Back to reports
      </Link>
      <ReportShell
        report={report}
        data={data}
        isLoading={isLoading}
        fromISO={fromISO}
        toISO={toISO}
        timezone={timezone}
      />
    </div>
  )
}
