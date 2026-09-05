import { describe, expect, setSystemTime, test } from 'bun:test'
import { buildBucketKeys } from '~/lib/dashboard-metrics'
import {
  lastInclusiveInstant,
  resolveDashboardRange,
  type RangePreset
} from '~/lib/dashboard-range'
import {
  calendarDateInTimeZone,
  dateKeyFromLocalDate,
  endOfDayInTimeZone,
  formatDateKey,
  isDateKey,
  localDateFromDateKey,
  startOfLocalDate
} from '~/lib/timezone'

/**
 * What nuqs `parseAsIsoDate` does: `YYYY-MM-DD` → UTC midnight `Date`.
 * @see node_modules/nuqs/dist/index.js parseAsIsoDate
 */
function parseAsIsoDate(value: string): Date {
  return new Date(value.slice(0, 10))
}

/** What nuqs `parseAsIsoDate.serialize` does. */
function serializeAsIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10)
}

/**
 * The previous custom-range read path: URL day → UTC Date → local getters →
 * restaurant day. This is the bug under test.
 */
function buggyResolveCustomFromUrl(
  fromKey: string,
  toKey: string,
  restaurantZone: string
) {
  const from = calendarDateInTimeZone(parseAsIsoDate(fromKey), restaurantZone)
  const to = endOfDayInTimeZone(
    calendarDateInTimeZone(parseAsIsoDate(toKey), restaurantZone),
    restaurantZone
  )
  return { from, to }
}

const RESTAURANT_ZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/Los_Angeles',
  'America/New_York',
  'Etc/GMT+12',
  'Pacific/Kiritimati',
  'America/Havana'
] as const

describe('isDateKey', () => {
  test('accepts real Gregorian days', () => {
    expect(isDateKey('2026-03-01')).toBe(true)
    expect(isDateKey('2024-02-29')).toBe(true)
    expect(isDateKey('2026-12-31')).toBe(true)
  })

  test('rejects malformed and non-existent days', () => {
    expect(isDateKey('2026-3-1')).toBe(false)
    expect(isDateKey('2026-03-01T00:00:00Z')).toBe(false)
    expect(isDateKey('2026-02-30')).toBe(false)
    expect(isDateKey('2025-02-29')).toBe(false)
    expect(isDateKey('not-a-date')).toBe(false)
    expect(isDateKey('')).toBe(false)
  })
})

describe('dateKeyFromLocalDate / localDateFromDateKey', () => {
  test('round-trips the calendar day a picker produced', () => {
    const picked = new Date(2026, 2, 1)
    expect(dateKeyFromLocalDate(picked)).toBe('2026-03-01')
    expect(localDateFromDateKey('2026-03-01')).toEqual(picked)
  })

  test('never uses toISOString, which rewrites the day ahead of UTC', () => {
    // Local midnight on 1 March. In every zone ahead of UTC, toISOString lands
    // on the previous UTC calendar day. The URL must keep the picked day.
    const picked = new Date(2026, 2, 1)
    const key = dateKeyFromLocalDate(picked)
    expect(key).toBe('2026-03-01')

    const isoDay = serializeAsIsoDate(picked)
    // When the process is ahead of UTC they disagree; when not, they may match.
    // The invariant is always: the key equals the local Y/M/D, not the ISO day.
    expect(key).toBe(
      `${picked.getFullYear()}-${String(picked.getMonth() + 1).padStart(2, '0')}-${String(picked.getDate()).padStart(2, '0')}`
    )
    if (picked.getTimezoneOffset() < 0) {
      // getTimezoneOffset is minutes behind UTC; negative means ahead of UTC.
      expect(isoDay).not.toBe(key)
    }
  })

  test('end-of-year and single-digit months pad correctly', () => {
    expect(dateKeyFromLocalDate(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(dateKeyFromLocalDate(new Date(2026, 11, 31))).toBe('2026-12-31')
  })
})

describe('startOfLocalDate (URL day → restaurant instant)', () => {
  test('keeps the named restaurant day in every zone', () => {
    for (const zone of RESTAURANT_ZONES) {
      const start = startOfLocalDate('2026-03-01', zone)
      expect(formatDateKey(start, zone)).toBe('2026-03-01')
    }
  })

  test('known offsets for common restaurant zones', () => {
    expect(startOfLocalDate('2026-03-01', 'UTC').toISOString()).toBe(
      '2026-03-01T00:00:00.000Z'
    )
    expect(startOfLocalDate('2026-03-01', 'Asia/Kolkata').toISOString()).toBe(
      '2026-02-28T18:30:00.000Z'
    )
    // Pacific Standard Time (UTC-8) in March before the spring-forward weekend.
    expect(
      startOfLocalDate('2026-03-01', 'America/Los_Angeles').toISOString()
    ).toBe('2026-03-01T08:00:00.000Z')
    expect(startOfLocalDate('2026-03-01', 'Etc/GMT+12').toISOString()).toBe(
      '2026-03-01T12:00:00.000Z'
    )
  })

  test('a day whose midnight never happens still maps to that day', () => {
    const start = startOfLocalDate('2026-03-08', 'America/Havana')
    expect(formatDateKey(start, 'America/Havana')).toBe('2026-03-08')
    expect(start.toISOString()).toBe('2026-03-08T05:00:00.000Z')
  })
})

describe('C-2 regression: parseAsIsoDate + calendarDateInTimeZone', () => {
  test('fixed path is independent of how the URL day is stored as a string', () => {
    // Manager picks 1–3 March for a Kolkata restaurant.
    const fromKey = '2026-03-01'
    const toKey = '2026-03-03'
    const zone = 'Asia/Kolkata'

    const fixed = resolveDashboardRange({
      preset: 'custom',
      fromKey,
      toKey,
      timeZone: zone
    })

    expect(formatDateKey(fixed.from, zone)).toBe('2026-03-01')
    // Exclusive end is the start of 4 March.
    expect(formatDateKey(fixed.to, zone)).toBe('2026-03-04')
    expect(formatDateKey(lastInclusiveInstant(fixed.to), zone)).toBe(
      '2026-03-03'
    )
    expect(fixed.from.toISOString()).toBe('2026-02-28T18:30:00.000Z')
    expect(fixed.to.toISOString()).toBe('2026-03-03T18:30:00.000Z')
  })

  test('buggy path shifts the restaurant day when the process is behind UTC', () => {
    const fromKey = '2026-03-01'
    const zone = 'Asia/Kolkata'
    const fixed = startOfLocalDate(fromKey, zone)
    const buggy = calendarDateInTimeZone(parseAsIsoDate(fromKey), zone)

    // parseAsIsoDate → 2026-03-01T00:00:00.000Z. Local getters then read the
    // viewer's calendar day of that instant. Behind UTC that is 28 February.
    const parsed = parseAsIsoDate(fromKey)
    const viewerDayOfUtcMidnight = parsed.getDate()

    if (viewerDayOfUtcMidnight !== 1) {
      expect(formatDateKey(buggy, zone)).not.toBe(fromKey)
      expect(buggy.getTime()).not.toBe(fixed.getTime())
    }

    // The fixed path never consults the process TZ.
    expect(formatDateKey(fixed, zone)).toBe(fromKey)
  })

  test('buggy serialize rewrites a picked day for zones ahead of UTC', () => {
    const picked = new Date(2026, 2, 1)
    const correctKey = dateKeyFromLocalDate(picked)
    const buggyKey = serializeAsIsoDate(picked)

    expect(correctKey).toBe('2026-03-01')
    if (picked.getTimezoneOffset() < 0) {
      expect(buggyKey).toBe('2026-02-28')
    }
  })

  test('full picker → URL → resolve round-trip under the fixed rules', () => {
    // Picker hands naive local Dates for 1 and 3 March.
    const pickFrom = new Date(2026, 2, 1)
    const pickTo = new Date(2026, 2, 3)

    const fromKey = dateKeyFromLocalDate(pickFrom)
    const toKey = dateKeyFromLocalDate(pickTo)
    expect(fromKey).toBe('2026-03-01')
    expect(toKey).toBe('2026-03-03')

    for (const zone of [
      'UTC',
      'Asia/Kolkata',
      'America/Los_Angeles',
      'Etc/GMT+12'
    ] as const) {
      const resolved = resolveDashboardRange({
        preset: 'custom',
        fromKey,
        toKey,
        timeZone: zone
      })

      expect(formatDateKey(resolved.from, zone)).toBe('2026-03-01')
      expect(formatDateKey(lastInclusiveInstant(resolved.to), zone)).toBe(
        '2026-03-03'
      )

      // Charts must cover exactly those three restaurant days.
      expect(buildBucketKeys(resolved.from, resolved.to, 'day', zone)).toEqual([
        '2026-03-01',
        '2026-03-02',
        '2026-03-03'
      ])
    }
  })

  test('buggy full round-trip drops and includes the wrong days when process is behind UTC', () => {
    const fromKey = '2026-03-01'
    const toKey = '2026-03-03'
    const zone = 'Asia/Kolkata'

    const fixed = resolveDashboardRange({
      preset: 'custom',
      fromKey,
      toKey,
      timeZone: zone
    })
    const buggy = buggyResolveCustomFromUrl(fromKey, toKey, zone)

    const parsed = parseAsIsoDate(fromKey)
    if (parsed.getDate() !== 1) {
      const fixedKeys = buildBucketKeys(fixed.from, fixed.to, 'day', zone)
      const buggyKeys = buildBucketKeys(buggy.from, buggy.to, 'day', zone)
      expect(fixedKeys).toEqual(['2026-03-01', '2026-03-02', '2026-03-03'])
      expect(buggyKeys).not.toEqual(fixedKeys)
      // The classic failure: weekend of 1–3 March becomes 28 Feb–2 March.
      expect(buggyKeys[0]).toBe('2026-02-28')
      expect(buggyKeys.at(-1)).toBe('2026-03-02')
    }
  })
})

describe('resolveDashboardRange presets', () => {
  // Fixed "now": 15:30 on 10 March 2026 in Kolkata (10:00 UTC).
  const now = new Date('2026-03-10T10:00:00.000Z')

  test('Today is the restaurant local day so far', () => {
    const { from, to } = resolveDashboardRange({
      preset: '1d',
      timeZone: 'Asia/Kolkata',
      now
    })
    expect(from.toISOString()).toBe('2026-03-09T18:30:00.000Z')
    expect(to.toISOString()).toBe(now.toISOString())
    expect(formatDateKey(from, 'Asia/Kolkata')).toBe('2026-03-10')
  })

  test('Last 7 days is today plus the six whole local days before it', () => {
    const { from } = resolveDashboardRange({
      preset: '7d',
      timeZone: 'America/New_York',
      now
    })
    // 10 March local in New York (EDT after 8 March) → start of 4 March.
    expect(formatDateKey(from, 'America/New_York')).toBe('2026-03-04')
    expect(from.toISOString()).toBe('2026-03-04T05:00:00.000Z')
  })

  test('Last 30 and 90 days count local calendar days, not 24-hour blocks', () => {
    const thirty = resolveDashboardRange({
      preset: '30d',
      timeZone: 'Asia/Kolkata',
      now
    })
    const ninety = resolveDashboardRange({
      preset: '90d',
      timeZone: 'Asia/Kolkata',
      now
    })

    expect(formatDateKey(thirty.from, 'Asia/Kolkata')).toBe('2026-02-09')
    expect(formatDateKey(ninety.from, 'Asia/Kolkata')).toBe('2025-12-11')
  })

  test('preset ranges ignore fromKey/toKey', () => {
    const { from } = resolveDashboardRange({
      preset: '7d',
      fromKey: '2020-01-01',
      toKey: '2020-01-02',
      timeZone: 'UTC',
      now
    })
    expect(formatDateKey(from, 'UTC')).toBe('2026-03-04')
  })

  test.each([
    ['1d', '2026-03-10'],
    ['7d', '2026-03-04'],
    ['30d', '2026-02-09'],
    ['90d', '2025-12-11']
  ] as const)(
    'preset %s starts on the expected Kolkata day',
    (preset: RangePreset, expectedFromKey) => {
      const { from } = resolveDashboardRange({
        preset,
        timeZone: 'Asia/Kolkata',
        now
      })
      expect(formatDateKey(from, 'Asia/Kolkata')).toBe(expectedFromKey)
    }
  )
})

describe('resolveDashboardRange custom', () => {
  test('missing keys fall back to last 30 local days through now', () => {
    const now = new Date('2026-03-10T10:00:00.000Z')
    const { from, to } = resolveDashboardRange({
      preset: 'custom',
      timeZone: 'Asia/Kolkata',
      now
    })
    expect(formatDateKey(from, 'Asia/Kolkata')).toBe('2026-02-09')
    expect(to.toISOString()).toBe(now.toISOString())
  })

  test('invalid keys are ignored like missing ones', () => {
    const now = new Date('2026-03-10T10:00:00.000Z')
    const { from } = resolveDashboardRange({
      preset: 'custom',
      fromKey: 'not-a-day',
      toKey: '2026-02-30',
      timeZone: 'UTC',
      now
    })
    expect(formatDateKey(from, 'UTC')).toBe('2026-02-09')
  })

  test('single-day custom range is that whole local day', () => {
    const { from, to } = resolveDashboardRange({
      preset: 'custom',
      fromKey: '2026-03-01',
      toKey: '2026-03-01',
      timeZone: 'America/Los_Angeles'
    })
    expect(from.toISOString()).toBe('2026-03-01T08:00:00.000Z')
    expect(to.toISOString()).toBe('2026-03-02T08:00:00.000Z')
    expect(buildBucketKeys(from, to, 'day', 'America/Los_Angeles')).toEqual([
      '2026-03-01'
    ])
  })

  test('inclusive end day is fully inside the half-open range', () => {
    const { from, to } = resolveDashboardRange({
      preset: 'custom',
      fromKey: '2026-03-01',
      toKey: '2026-03-03',
      timeZone: 'Asia/Kolkata'
    })

    // An order at the last second of 3 March Kolkata is still included.
    const lastSecond = new Date('2026-03-03T18:29:59.999Z')
    expect(lastSecond.getTime()).toBeGreaterThanOrEqual(from.getTime())
    expect(lastSecond.getTime()).toBeLessThan(to.getTime())

    // An order at the first instant of 4 March is out.
    expect(to.getTime()).toBe(new Date('2026-03-03T18:30:00.000Z').getTime())
  })

  test('unusable zone falls back to UTC rather than throwing', () => {
    const { from } = resolveDashboardRange({
      preset: 'custom',
      fromKey: '2026-03-01',
      toKey: '2026-03-01',
      timeZone: 'Not/AZone'
    })
    expect(from.toISOString()).toBe('2026-03-01T00:00:00.000Z')
  })

  test('ISO strings on the resolved range match the instants', () => {
    const resolved = resolveDashboardRange({
      preset: 'custom',
      fromKey: '2026-03-01',
      toKey: '2026-03-03',
      timeZone: 'UTC'
    })
    expect(resolved.fromISO).toBe(resolved.from.toISOString())
    expect(resolved.toISO).toBe(resolved.to.toISOString())
    expect(resolved.fromISO).toBe('2026-03-01T00:00:00.000Z')
    expect(resolved.toISO).toBe('2026-03-04T00:00:00.000Z')
  })
})

describe('lastInclusiveInstant', () => {
  test('labels the inclusive end day of a half-open custom range', () => {
    const { to } = resolveDashboardRange({
      preset: 'custom',
      fromKey: '2026-03-01',
      toKey: '2026-03-03',
      timeZone: 'Asia/Kolkata'
    })
    expect(formatDateKey(lastInclusiveInstant(to), 'Asia/Kolkata')).toBe(
      '2026-03-03'
    )
    // The exclusive bound itself is already 4 March.
    expect(formatDateKey(to, 'Asia/Kolkata')).toBe('2026-03-04')
  })
})

describe('custom range across DST and midnight-shift zones', () => {
  test('spring-forward weekend in New York still covers the named days', () => {
    // Clocks spring forward on 8 March 2026.
    const { from, to } = resolveDashboardRange({
      preset: 'custom',
      fromKey: '2026-03-07',
      toKey: '2026-03-09',
      timeZone: 'America/New_York'
    })
    expect(buildBucketKeys(from, to, 'day', 'America/New_York')).toEqual([
      '2026-03-07',
      '2026-03-08',
      '2026-03-09'
    ])
  })

  test('Havana midnight-skip day is still a selectable custom day', () => {
    const { from, to } = resolveDashboardRange({
      preset: 'custom',
      fromKey: '2026-03-08',
      toKey: '2026-03-08',
      timeZone: 'America/Havana'
    })
    expect(formatDateKey(from, 'America/Havana')).toBe('2026-03-08')
    expect(buildBucketKeys(from, to, 'day', 'America/Havana')).toEqual([
      '2026-03-08'
    ])
  })
})

describe('preset ranges as time advances', () => {
  test('the local start stays fixed while the upper bound advances', () => {
    // Both instants are still 10 March in Kolkata (UTC+5:30).
    setSystemTime(new Date('2026-03-10T04:00:00.000Z'))
    try {
      const morning = resolveDashboardRange({
        preset: '1d',
        timeZone: 'Asia/Kolkata',
        now: new Date()
      })
      setSystemTime(new Date('2026-03-10T17:00:00.000Z'))
      const evening = resolveDashboardRange({
        preset: '1d',
        timeZone: 'Asia/Kolkata',
        now: new Date()
      })
      expect(morning.from.toISOString()).toBe(evening.from.toISOString())
      expect(morning.to.toISOString()).toBe('2026-03-10T04:00:00.000Z')
      expect(evening.to.toISOString()).toBe('2026-03-10T17:00:00.000Z')
      expect(formatDateKey(morning.from, 'Asia/Kolkata')).toBe('2026-03-10')
    } finally {
      setSystemTime()
    }
  })
})
