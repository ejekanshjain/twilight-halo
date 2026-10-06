import { describe, expect, test } from 'bun:test'
import type { SQL } from 'drizzle-orm'
import { db } from '~/db'
import { salesOrdersTable } from '~/db/schema'
import {
  assertDashboardDateRange,
  assertDashboardDateRangeInput,
  bucketExpr,
  buildBucketKeys,
  hourExpr,
  MAX_DASHBOARD_RANGE_DAYS,
  MAX_DASHBOARD_RANGE_MS
} from '~/lib/dashboard-metrics'
import { AppError } from '~/lib/errors'
import {
  formatDateKey,
  resolveTimeZone,
  startOfDayInTimeZone
} from '~/lib/timezone'

// 01:30 on 11 January in Kolkata, 20:00 on 10 January in UTC. Every case below
// uses an instant whose local and UTC calendar dates disagree, since that is
// the only situation in which a timezone bug is visible.
const LATE_DINNER = new Date('2026-01-10T20:00:00.000Z')

describe('resolveTimeZone', () => {
  test('accepts IANA zones and falls back to UTC otherwise', () => {
    expect(resolveTimeZone('Asia/Kolkata')).toBe('Asia/Kolkata')
    expect(resolveTimeZone('America/Los_Angeles')).toBe('America/Los_Angeles')
    expect(resolveTimeZone('UTC')).toBe('UTC')

    expect(resolveTimeZone(null)).toBe('UTC')
    expect(resolveTimeZone('')).toBe('UTC')
    expect(resolveTimeZone('Not/AZone')).toBe('UTC')
  })

  test('rejects anything that could break out of an inlined SQL literal', () => {
    for (const hostile of [
      "UTC'; drop table sales_orders; --",
      "Asia/Kolkata') , (select 1",
      'UTC\\',
      'Asia/Kolkata; select 1'
    ]) {
      expect(resolveTimeZone(hostile)).toBe('UTC')
    }
  })
})

describe('formatDateKey', () => {
  test('reports the local calendar date, not the UTC one', () => {
    expect(formatDateKey(LATE_DINNER, 'UTC')).toBe('2026-01-10')
    expect(formatDateKey(LATE_DINNER, 'Asia/Kolkata')).toBe('2026-01-11')
    expect(formatDateKey(LATE_DINNER, 'America/Los_Angeles')).toBe('2026-01-10')
  })

  test('handles midnight, where a wrong hour-cycle would shift the day', () => {
    expect(
      formatDateKey(new Date('2026-01-10T18:30:00.000Z'), 'Asia/Kolkata')
    ).toBe('2026-01-11')
  })
})

describe('startOfDayInTimeZone', () => {
  test('returns the local midnight as an instant', () => {
    expect(
      startOfDayInTimeZone(LATE_DINNER, 'Asia/Kolkata').toISOString()
    ).toBe('2026-01-10T18:30:00.000Z')
    expect(startOfDayInTimeZone(LATE_DINNER, 'UTC').toISOString()).toBe(
      '2026-01-10T00:00:00.000Z'
    )
  })

  test('uses the offset in force at midnight, not at the instant', () => {
    // 06:00 EDT on the morning clocks moved forward. Midnight that day was
    // still EST, so a single-pass offset conversion would land an hour late.
    const afterSpringForward = new Date('2026-03-08T10:00:00.000Z')
    expect(
      startOfDayInTimeZone(afterSpringForward, 'America/New_York').toISOString()
    ).toBe('2026-03-08T05:00:00.000Z')
  })

  test('falls back to UTC for an unusable zone rather than throwing', () => {
    expect(startOfDayInTimeZone(LATE_DINNER, 'Not/AZone').toISOString()).toBe(
      '2026-01-10T00:00:00.000Z'
    )
  })
})

describe('assertDashboardDateRange', () => {
  test('accepts ordered ranges up to 366 days', () => {
    const from = new Date('2026-01-01T00:00:00.000Z')
    expect(() =>
      assertDashboardDateRange(
        from,
        new Date(from.getTime() + MAX_DASHBOARD_RANGE_MS)
      )
    ).not.toThrow()
  })

  test('rejects invalid Date objects', () => {
    expect(() =>
      assertDashboardDateRange(new Date('invalid'), new Date('2026-01-01'))
    ).toThrow('must be valid')
  })

  test('rejects inverted ranges and spans over 366 days', () => {
    const from = new Date('2026-01-10T00:00:00.000Z')
    const to = new Date('2026-01-01T00:00:00.000Z')
    expect(() => assertDashboardDateRange(from, to)).toThrow(RangeError)

    expect(() =>
      assertDashboardDateRange(
        from,
        new Date(from.getTime() + MAX_DASHBOARD_RANGE_MS + 1)
      )
    ).toThrow(new RegExp(`cannot exceed ${MAX_DASHBOARD_RANGE_DAYS} days`))
  })

  test('counts the limit in local calendar days across daylight saving', () => {
    const zone = 'America/New_York'
    const from = new Date('2020-03-09T04:00:00.000Z')
    const day366End = new Date('2021-03-10T05:00:00.000Z')

    // These are 366 local days, but the end offset makes the instant span
    // 366 days and one hour. A fixed-millisecond cap rejects a valid range.
    expect(() => assertDashboardDateRange(from, day366End, zone)).not.toThrow()

    const day367End = new Date('2021-03-11T05:00:00.000Z')
    expect(() => assertDashboardDateRange(from, day367End, zone)).toThrow(
      new RegExp(`cannot exceed ${MAX_DASHBOARD_RANGE_DAYS} days`)
    )
  })
})

describe('assertDashboardDateRangeInput', () => {
  test('turns an inverted range into a customer-facing message', () => {
    expect(() =>
      assertDashboardDateRangeInput(
        new Date('2026-01-10T00:00:00.000Z'),
        new Date('2026-01-01T00:00:00.000Z'),
        'UTC'
      )
    ).toThrow(AppError)
    try {
      assertDashboardDateRangeInput(
        new Date('2026-01-10T00:00:00.000Z'),
        new Date('2026-01-01T00:00:00.000Z'),
        'UTC'
      )
    } catch (error) {
      expect(error).toBeInstanceOf(AppError)
      expect((error as AppError).message).toMatch(/invalid/)
    }
  })

  test('tells you to pick a shorter range when the window is too long', () => {
    const from = new Date('2026-01-01T00:00:00.000Z')
    try {
      assertDashboardDateRangeInput(
        from,
        new Date(from.getTime() + MAX_DASHBOARD_RANGE_MS + 86400000),
        'UTC'
      )
      throw new Error('expected a range error')
    } catch (error) {
      expect(error).toBeInstanceOf(AppError)
      expect((error as AppError).message).toMatch(
        new RegExp(`exceeds ${MAX_DASHBOARD_RANGE_DAYS} days`)
      )
    }
  })
})

describe('buildBucketKeys', () => {
  const to = new Date('2026-01-11T20:00:00.000Z')

  test('refuses inverted or unbounded ranges before allocating keys', () => {
    expect(() =>
      buildBucketKeys(
        new Date('2026-01-10T00:00:00.000Z'),
        new Date('2026-01-01T00:00:00.000Z'),
        'day',
        'UTC'
      )
    ).toThrow(RangeError)

    const from = new Date('2000-01-01T00:00:00.000Z')
    expect(() =>
      buildBucketKeys(
        from,
        new Date(from.getTime() + MAX_DASHBOARD_RANGE_MS + 1),
        'day',
        'UTC'
      )
    ).toThrow(RangeError)
  })

  test('returns no buckets for an empty range away from midnight', () => {
    const boundary = new Date('2026-01-10T12:00:00.000Z')
    expect(buildBucketKeys(boundary, boundary, 'day', 'UTC')).toEqual([])
  })

  test('generates day keys in the given zone', () => {
    expect(buildBucketKeys(LATE_DINNER, to, 'day', 'UTC')).toEqual([
      '2026-01-10',
      '2026-01-11'
    ])
    expect(buildBucketKeys(LATE_DINNER, to, 'day', 'Asia/Kolkata')).toEqual([
      '2026-01-11',
      '2026-01-12'
    ])
  })

  test('the exclusive end bound does not add a phantom day', () => {
    // A custom range of 1-3 March resolves to a `to` of midnight on the 4th,
    // which the query never includes. Keying off `to` would chart an empty
    // fourth day.
    const keys = buildBucketKeys(
      new Date('2026-02-28T18:30:00.000Z'),
      new Date('2026-03-03T18:30:00.000Z'),
      'day',
      'Asia/Kolkata'
    )

    expect(keys).toEqual(['2026-03-01', '2026-03-02', '2026-03-03'])
  })

  test('week keys are Mondays, matching date_trunc', () => {
    const keys = buildBucketKeys(
      new Date('2026-01-07T12:00:00.000Z'),
      new Date('2026-03-04T12:00:00.000Z'),
      'week',
      'UTC'
    )

    expect(keys[0]).toBe('2026-01-05')
    expect(keys.at(-1)).toBe('2026-03-02')
    for (const key of keys) {
      expect(new Date(`${key}T00:00:00Z`).getUTCDay()).toBe(1)
    }
  })

  test('spans a fall-back change without duplicating a day', () => {
    // Clocks go back on 1 November in New York, making that day 25 hours.
    // Walking the range in fixed 24-hour steps would emit it twice.
    const keys = buildBucketKeys(
      new Date('2026-10-30T12:00:00.000Z'),
      new Date('2026-11-03T12:00:00.000Z'),
      'day',
      'America/New_York'
    )

    expect(keys).toEqual([
      '2026-10-30',
      '2026-10-31',
      '2026-11-01',
      '2026-11-02',
      '2026-11-03'
    ])
  })

  test('spans a zone that shifts at midnight without losing a day', () => {
    // Havana skips the hour 00:00 on 8 March, so that local day begins at
    // 01:00. The key for it still has to appear exactly once.
    const keys = buildBucketKeys(
      new Date('2026-03-06T12:00:00.000Z'),
      new Date('2026-03-10T12:00:00.000Z'),
      'day',
      'America/Havana'
    )

    expect(keys).toEqual([
      '2026-03-06',
      '2026-03-07',
      '2026-03-08',
      '2026-03-09',
      '2026-03-10'
    ])
  })

  test('spans a DST change without dropping or duplicating a day', () => {
    const keys = buildBucketKeys(
      new Date('2026-03-06T12:00:00.000Z'),
      new Date('2026-03-10T12:00:00.000Z'),
      'day',
      'America/New_York'
    )

    expect(keys).toEqual([
      '2026-03-06',
      '2026-03-07',
      '2026-03-08',
      '2026-03-09',
      '2026-03-10'
    ])
  })
})

describe('SQL expressions', () => {
  const compile = (expression: SQL<string> | SQL<number>) =>
    db.select({ value: expression }).from(salesOrdersTable).toSQL().sql

  test('bucketExpr shifts the column into the restaurant zone', () => {
    const query = compile(
      bucketExpr(salesOrdersTable.createdAt, 'day', 'Asia/Kolkata')
    )
    expect(query).toContain("AT TIME ZONE 'Asia/Kolkata'")
    expect(query).toContain("date_trunc('day'")
  })

  test('hourExpr shifts the column into the restaurant zone', () => {
    expect(
      compile(hourExpr(salesOrdersTable.createdAt, 'America/Los_Angeles'))
    ).toContain(
      `extract(hour from "created_at" AT TIME ZONE 'America/Los_Angeles')`
    )
  })

  test('an unusable zone degrades to UTC instead of reaching the query', () => {
    expect(
      compile(
        bucketExpr(
          salesOrdersTable.createdAt,
          'day',
          "UTC'; drop table sales_orders; --"
        )
      )
    ).toContain("AT TIME ZONE 'UTC'")
  })
})
