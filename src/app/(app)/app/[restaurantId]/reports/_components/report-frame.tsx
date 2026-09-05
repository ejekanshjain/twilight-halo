'use client'

import type { ReactNode } from 'react'
import { DashboardLoadError } from '~/components/dashboard/dashboard-load-error'

type ReportFrameProps = {
  showHardError: boolean
  showSoftError: boolean
  isFetching: boolean
  onRetry: () => void
  children: ReactNode
}

/**
 * Error handling shared by every report: a full-page error when nothing has
 * loaded, a banner above the last good numbers when a refetch fails.
 */
export function ReportFrame({
  showHardError,
  showSoftError,
  isFetching,
  onRetry,
  children
}: ReportFrameProps) {
  if (showHardError) {
    return (
      <DashboardLoadError
        variant="page"
        isRetrying={isFetching}
        onRetry={onRetry}
      />
    )
  }

  return (
    <div className="flex flex-col gap-6">
      {showSoftError ? (
        <DashboardLoadError
          variant="banner"
          isRetrying={isFetching}
          onRetry={onRetry}
        />
      ) : null}
      {children}
    </div>
  )
}

/**
 * True when bucket keys are one week apart, so headings can say "Week
 * starting" instead of "Day". Keys are calendar days, compared in UTC.
 */
export function isWeeklySeries(keys: string[]): boolean {
  const [first, second] = keys
  if (!first || !second) return false
  return Date.parse(second) - Date.parse(first) === 7 * 86_400_000
}

/**
 * Money strings feed the charts as binary floats. This is the one place a
 * report amount becomes a number, and it is for drawing only: nothing is
 * summed or compared after this point.
 */
export function chartValue(value: string): number {
  return Number(value)
}

/** A money time series in the shape `TrendArea` draws. */
export function chartSeries(points: Array<{ date: string; value: string }>) {
  return points.map(point => ({
    date: point.date,
    value: chartValue(point.value)
  }))
}
