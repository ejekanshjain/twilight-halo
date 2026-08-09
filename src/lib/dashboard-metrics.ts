/**
 * Shared helpers for building dashboard metrics.
 *
 * These utilities are used by the admin and restaurant dashboard server
 * actions to bucket time-series data, compute period-over-period deltas, and
 * zero-fill gaps so charts render a continuous axis.
 */
import 'server-only'

import { type AnyColumn, sql } from 'drizzle-orm'
import {
  MAX_DASHBOARD_RANGE_DAYS,
  MAX_DASHBOARD_RANGE_MS
} from '~/lib/constants'
import { AppError, AppErrorCode } from '~/lib/errors'
import {
  formatDateKey,
  resolveTimeZone,
  startOfDaysAgoInTimeZone,
  utcMidnight
} from '~/lib/timezone'

export { MAX_DASHBOARD_RANGE_DAYS, MAX_DASHBOARD_RANGE_MS }

const DAY_MS = 86_400_000

export type Granularity = 'day' | 'week'

/** Number of restaurant calendar days touched by half-open `[from, to)`. */
function rangeDayCount(from: Date, to: Date, timeZone: string): number {
  if (to.getTime() <= from.getTime()) return 0

  const tz = resolveTimeZone(timeZone)
  const startKey = formatDateKey(from, tz)
  const lastInclusiveKey = formatDateKey(new Date(to.getTime() - 1), tz)
  return (
    Math.floor(
      (utcMidnight(lastInclusiveKey) - utcMidnight(startKey)) / DAY_MS
    ) + 1
  )
}

/**
 * Reject inverted or unbounded ranges before bucket generation.
 * Action schemas enforce this at the boundary; this is the last line of defence.
 */
export function assertDashboardDateRange(
  from: Date,
  to: Date,
  timeZone = 'UTC'
): void {
  const fromMs = from.getTime()
  const toMs = to.getTime()
  if (!Number.isFinite(fromMs) || !Number.isFinite(toMs)) {
    throw new RangeError('Dashboard range dates must be valid')
  }
  if (fromMs > toMs) {
    throw new RangeError('Dashboard range start must be on or before end')
  }
  if (rangeDayCount(from, to, timeZone) > MAX_DASHBOARD_RANGE_DAYS) {
    throw new RangeError(
      `Dashboard range cannot exceed ${MAX_DASHBOARD_RANGE_DAYS} days`
    )
  }
}

/** Enforce the range cap at an action boundary with customer-safe guidance. */
export function assertDashboardDateRangeInput(
  from: Date,
  to: Date,
  timeZone: string
): void {
  try {
    assertDashboardDateRange(from, to, timeZone)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error

    const message = error.message.includes('cannot exceed')
      ? `This date range exceeds ${MAX_DASHBOARD_RANGE_DAYS} days. Select a shorter range.`
      : 'This date range is invalid. Select a valid start and end date.'
    throw new AppError(AppErrorCode.BAD_REQUEST, message)
  }
}

/**
 * Bucket by day for short windows, by week for longer ones.
 *
 * The span is counted in the restaurant's calendar days, the same ones the
 * buckets use, so a range does not switch granularity purely because the server
 * happens to be a few hours either side of the viewer.
 */
export function getGranularity(
  from: Date,
  to: Date,
  timeZone: string
): Granularity {
  return rangeDayCount(from, to, timeZone) <= 31 ? 'day' : 'week'
}

/**
 * The window with the same calendar-day count immediately preceding half-open
 * `[from, to)`, used for period-over-period deltas.
 *
 * Length is counted in restaurant calendar days, not fixed milliseconds. A
 * fixed-ms copy shifts by a day when the previous window crosses a spring-
 * forward or fall-back, so "last 7 days vs the 7 before" would compare 7 days
 * to 8 (or 6) and the delta would lie.
 */
export function getPreviousRange(from: Date, to: Date, timeZone: string) {
  const tz = resolveTimeZone(timeZone)

  if (to.getTime() <= from.getTime()) {
    return { from: new Date(from.getTime()), to: new Date(from.getTime()) }
  }

  const dayCount = rangeDayCount(from, to, tz)
  const lastPreviousInstant = new Date(from.getTime() - 1)

  return {
    from: startOfDaysAgoInTimeZone(lastPreviousInstant, tz, dayCount - 1),
    to: new Date(from.getTime())
  }
}

/**
 * SQL expression that truncates a `timestamptz` column to the bucket boundary
 * in `timeZone` and formats it as `YYYY-MM-DD`, matching {@link buildBucketKeys}.
 *
 * `AT TIME ZONE` converts the instant to local wall-clock time before
 * truncating, so a day boundary is the restaurant's midnight rather than the
 * Postgres session's. Both the unit and the zone are inlined as literals rather
 * than bound parameters: Postgres treats bound parameters in SELECT and GROUP
 * BY as distinct expressions and would reject the query with "must appear in
 * the GROUP BY clause". {@link resolveTimeZone} is what makes inlining safe.
 */
export function bucketExpr(
  column: AnyColumn,
  granularity: Granularity,
  timeZone: string
) {
  const unit = granularity === 'week' ? 'week' : 'day'
  const zone = resolveTimeZone(timeZone)
  return sql<string>`to_char(date_trunc(${sql.raw(`'${unit}'`)}, ${column} AT TIME ZONE ${sql.raw(`'${zone}'`)}), 'YYYY-MM-DD')`
}

/** Local hour of day (0-23) for a `timestamptz` column, used for peak hours. */
export function hourExpr(column: AnyColumn, timeZone: string) {
  const zone = resolveTimeZone(timeZone)
  return sql<number>`extract(hour from ${column} AT TIME ZONE ${sql.raw(`'${zone}'`)})`
}

/**
 * Ordered list of every bucket key in the half-open range [from, to) for the
 * given granularity, expressed in `timeZone` so the keys line up with
 * {@link bucketExpr}.
 *
 * The last key comes from the final instant the range includes, not from `to`
 * itself. `to` is exclusive, so a range ending exactly at midnight would
 * otherwise emit a trailing bucket the query can never put a row in, and the
 * chart would end on a phantom empty day.
 *
 * Keys are pure calendar dates, so the walk happens on UTC-anchored midnights
 * where every step is exactly 24 hours and DST cannot skew it.
 */
export function buildBucketKeys(
  from: Date,
  to: Date,
  granularity: Granularity,
  timeZone: string
): string[] {
  assertDashboardDateRange(from, to, timeZone)

  if (to.getTime() === from.getTime()) return []

  const tz = resolveTimeZone(timeZone)
  const start = utcMidnight(formatDateKey(from, tz))
  const end = utcMidnight(formatDateKey(new Date(to.getTime() - 1), tz))
  const step = granularity === 'week' ? 7 * DAY_MS : DAY_MS

  const keys: string[] = []
  for (
    let cursor = granularity === 'week' ? startOfIsoWeek(start) : start;
    cursor <= end;
    cursor += step
  ) {
    keys.push(new Date(cursor).toISOString().slice(0, 10))
  }
  return keys
}

/** Monday of the week containing `utcMs`, matching `date_trunc('week', …)`. */
function startOfIsoWeek(utcMs: number): number {
  const weekday = new Date(utcMs).getUTCDay()
  return utcMs - ((weekday + 6) % 7) * DAY_MS
}

/**
 * Percentage change from `previous` to `current`. Returns null when there is
 * no baseline to compare against (avoids divide-by-zero noise).
 */
export function pctDelta(current: number, previous: number): number | null {
  if (previous === 0) return current === 0 ? 0 : null
  return ((current - previous) / previous) * 100
}

/**
 * Merge aggregated rows onto the full set of bucket keys, filling missing
 * buckets with zero so charts have a continuous x-axis.
 */
export function zeroFill(
  keys: string[],
  rows: Array<{ bucket: string; value: number | string }>
): Array<{ date: string; value: number }> {
  const map = new Map(rows.map(r => [r.bucket, toNumber(r.value)]))
  return keys.map(k => ({ date: k, value: map.get(k) ?? 0 }))
}

/** Coerce a possibly-null Drizzle aggregate (string/number) to a number. */
export function toNumber(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0
  return typeof value === 'number' ? value : Number(value)
}
