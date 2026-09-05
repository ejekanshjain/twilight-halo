import 'server-only'

import { eq, sql, type AnyColumn } from 'drizzle-orm'
import { db } from '~/db'
import { restaurantsTable } from '~/db/schema'
import { currencyDigits } from '~/lib/currency'
import {
  assertDashboardDateRangeInput,
  buildBucketKeys,
  getGranularity,
  getPreviousRange,
  pctDelta,
  toNumber,
  type Granularity
} from '~/lib/dashboard-metrics'
import { AppError, AppErrorCode } from '~/lib/errors'
import { money, moneyString, roundMoney, type MoneyInput } from '~/lib/money'
import { assertCanManageRestaurant } from '~/lib/restaurant-access'

/**
 * Everything a report query needs: the authorized restaurant, the validated
 * half-open range, the equal-length previous range, the restaurant's zone and
 * currency, and the bucket keys the time series must line up with.
 */
export type ReportContext = {
  restaurantId: string
  from: Date
  to: Date
  prev: { from: Date; to: Date }
  timeZone: string
  currencyCode: string
  /** Minor-unit digits of the restaurant currency, for averages. */
  digits: number
  granularity: Granularity
  keys: string[]
}

/**
 * Authorize the caller and resolve the report range for one restaurant.
 *
 * Every report shows money, so owners and admins only. All boundaries are the
 * restaurant's local days: bucket keys generated here and the SQL bucket
 * labels from `bucketExpr` must agree, or a series silently comes back empty.
 */
export async function loadReportContext(
  input: { restaurantId: string; from: Date; to: Date },
  userId: string
): Promise<ReportContext> {
  const { restaurantId, from, to } = input
  await assertCanManageRestaurant(restaurantId, userId)

  const restaurant = await db.query.restaurantsTable.findFirst({
    where: eq(restaurantsTable.id, restaurantId),
    columns: { timezone: true, currencyCode: true }
  })
  if (!restaurant) {
    throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
  }
  const { timezone: timeZone, currencyCode } = restaurant

  assertDashboardDateRangeInput(from, to, timeZone)
  const granularity = getGranularity(from, to, timeZone)

  return {
    restaurantId,
    from,
    to,
    prev: getPreviousRange(from, to, timeZone),
    timeZone,
    currencyCode,
    digits: currencyDigits(currencyCode),
    granularity,
    keys: buildBucketKeys(from, to, granularity, timeZone)
  }
}

/** `coalesce(sum(column), 0)` as text, so Postgres keeps the money scale. */
export function sumOf(column: AnyColumn) {
  return sql<string>`coalesce(sum(${column}), 0)`
}

/**
 * Normalise a money aggregate read from the database (`'150.0000'`, or null
 * for an empty group) to a fixed string at the currency scale, the form every
 * report returns. Throws when a value carries more precision than the
 * currency, because that means a write skipped its rounding.
 */
export function amount(value: MoneyInput | null | undefined, digits: number) {
  return moneyString(value ?? 0, digits)
}

/**
 * `total / count` rounded to the currency scale, or 0 when there is nothing to
 * average. Division happens in decimal, never in binary floating point.
 */
export function averageAmount(
  total: MoneyInput | null | undefined,
  count: number,
  digits: number
): string {
  if (count <= 0) return amount(0, digits)
  return moneyString(roundMoney(money(total ?? 0).div(count), digits), digits)
}

/** Percentage change between two money strings, for period-over-period cards. */
export function moneyDelta(current: string, previous: string) {
  return pctDelta(money(current).toNumber(), money(previous).toNumber())
}

/** A point on a time-series chart, keyed by the restaurant-local bucket. */
export type SeriesPoint = { date: string; value: string }

/**
 * Merge grouped rows onto the full list of bucket keys so every bucket is
 * present. Missing buckets get `empty`, which keeps tables and charts
 * continuous across days with no activity.
 */
export function zeroFillRows<T extends object>(
  keys: string[],
  rows: Array<{ bucket: string } & T>,
  empty: T
): Array<{ bucket: string } & T> {
  const byBucket = new Map(rows.map(row => [row.bucket, row]))
  return keys.map(key => byBucket.get(key) ?? { bucket: key, ...empty })
}

/** Zero-filled money series from `{ bucket, value }` aggregate rows. */
export function zeroFillSeries(
  keys: string[],
  rows: Array<{ bucket: string; value: string | null }>,
  digits: number
): SeriesPoint[] {
  const byBucket = new Map(rows.map(row => [row.bucket, row.value]))
  return keys.map(key => ({
    date: key,
    value: amount(byBucket.get(key), digits)
  }))
}

export { toNumber }
