/**
 * Shared helpers for building dashboard metrics.
 *
 * These utilities are used by the admin and restaurant dashboard server
 * actions to bucket time-series data, compute period-over-period deltas, and
 * zero-fill gaps so charts render a continuous axis.
 */
import { differenceInCalendarDays } from 'date-fns'
import { type AnyColumn, sql } from 'drizzle-orm'

export type Granularity = 'day' | 'week'

const DAY_MS = 86_400_000

/**
 * Narrow an arbitrary string to an IANA time zone, falling back to UTC.
 *
 * Every caller passes a value that originates from `restaurants.timezone`, and
 * the result is inlined into SQL, so this is the boundary that keeps an
 * unusable or hostile value out of the query.
 */
export function resolveTimeZone(timeZone: string | null | undefined): string {
  if (!timeZone || !/^[A-Za-z0-9+_\-/]{1,64}$/.test(timeZone)) return 'UTC'

  try {
    new Intl.DateTimeFormat('en-US', { timeZone })
    return timeZone
  } catch {
    return 'UTC'
  }
}

const partsCache = new Map<string, Intl.DateTimeFormat>()

function partsFormatter(timeZone: string) {
  let formatter = partsCache.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    })
    partsCache.set(timeZone, formatter)
  }
  return formatter
}

/** Wall-clock fields of `instant` in `timeZone`. */
function wallClock(instant: Date, timeZone: string) {
  const parts = partsFormatter(timeZone).formatToParts(instant)
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find(p => p.type === type)?.value ?? 0)

  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    // Intl renders midnight as hour 24 in some locales' hour-cycle handling.
    hour: read('hour') % 24,
    minute: read('minute'),
    second: read('second')
  }
}

/** Offset of `timeZone` from UTC at `instant`, in milliseconds. */
function offsetMs(instant: Date, timeZone: string): number {
  const w = wallClock(instant, timeZone)
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second)
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000
}

/** Calendar date of `instant` in `timeZone`, as `YYYY-MM-DD`. */
export function formatDateKey(instant: Date, timeZone: string): string {
  const w = wallClock(instant, resolveTimeZone(timeZone))
  return `${w.year}-${String(w.month).padStart(2, '0')}-${String(w.day).padStart(2, '0')}`
}

/**
 * The instant at which the calendar day containing `instant` began in
 * `timeZone`. Used for "today" counters, which must roll over at the
 * restaurant's local midnight rather than the server's.
 */
export function startOfDayInTimeZone(instant: Date, timeZone: string): Date {
  const tz = resolveTimeZone(timeZone)
  const localMidnight = utcMidnight(formatDateKey(instant, tz))

  // Subtract the offset twice: the first pass lands near the right instant, the
  // second corrects for a DST transition between midnight and `instant`.
  const approximate = localMidnight - offsetMs(instant, tz)
  return new Date(localMidnight - offsetMs(new Date(approximate), tz))
}

/** Parse a `YYYY-MM-DD` key into the matching UTC midnight, in milliseconds. */
function utcMidnight(key: string): number {
  const [year = 1970, month = 1, day = 1] = key.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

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
 * Ordered list of every bucket key in [from, to] for the given granularity,
 * expressed in `timeZone` so the keys line up with {@link bucketExpr}.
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
  const tz = resolveTimeZone(timeZone)
  const start = utcMidnight(formatDateKey(from, tz))
  const end = utcMidnight(formatDateKey(to, tz))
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
