/**
 * Shared helpers for building dashboard metrics.
 *
 * These utilities are used by the admin and restaurant dashboard server
 * actions to bucket time-series data, compute period-over-period deltas, and
 * zero-fill gaps so charts render a continuous axis.
 */
import {
  differenceInCalendarDays,
  eachDayOfInterval,
  eachWeekOfInterval,
  format,
  startOfDay,
  startOfWeek
} from 'date-fns'
import { type AnyColumn, sql } from 'drizzle-orm'

export type Granularity = 'day' | 'week'

/** Bucket by day for short windows, by week for longer ones. */
export function getGranularity(from: Date, to: Date): Granularity {
  return differenceInCalendarDays(to, from) <= 31 ? 'day' : 'week'
}

/**
 * The equal-length window immediately preceding [from, to], used to compute
 * period-over-period deltas.
 */
export function getPreviousRange(from: Date, to: Date) {
  const span = to.getTime() - from.getTime()
  return { from: new Date(from.getTime() - span), to: new Date(from.getTime()) }
}

/**
 * SQL expression that truncates a timestamp column to the bucket boundary and
 * formats it as `YYYY-MM-DD` so it can be matched against {@link buildBucketKeys}.
 *
 * The granularity is inlined as a literal (not a bound parameter) so that the
 * identical expression in SELECT and GROUP BY is recognised as the same by
 * Postgres — bound parameters in different positions are treated as distinct
 * expressions and would trigger a "must appear in the GROUP BY clause" error.
 */
export function bucketExpr(column: AnyColumn, granularity: Granularity) {
  const unit = granularity === 'week' ? 'week' : 'day'
  return sql<string>`to_char(date_trunc(${sql.raw(`'${unit}'`)}, ${column}), 'YYYY-MM-DD')`
}

/** Ordered list of every bucket key in [from, to] for the given granularity. */
export function buildBucketKeys(
  from: Date,
  to: Date,
  granularity: Granularity
): string[] {
  if (granularity === 'week') {
    return eachWeekOfInterval(
      { start: from, end: to },
      { weekStartsOn: 1 }
    ).map(d => format(startOfWeek(d, { weekStartsOn: 1 }), 'yyyy-MM-dd'))
  }
  return eachDayOfInterval({ start: from, end: to }).map(d =>
    format(startOfDay(d), 'yyyy-MM-dd')
  )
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
