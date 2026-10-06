import { describe, expect, test } from 'bun:test'
import { formatDateLabel, formatNumber } from '~/components/dashboard/format'
import {
  assertDashboardDateRange,
  buildBucketKeys,
  getGranularity,
  getPreviousRange,
  pctDelta,
  zeroFill
} from '~/lib/dashboard-metrics'
import { resolveDashboardRange } from '~/lib/dashboard-range'
import { formatDate, formatDateTime, formatTime } from '~/lib/format-date'
import {
  calendarDateInTimeZone,
  dateKeyFromLocalDate,
  endOfDayInTimeZone,
  formatDateKey,
  isDateKey,
  localDateFromDateKey,
  resolveTimeZone,
  startOfDayInTimeZone,
  startOfDaysAgoInTimeZone,
  startOfLocalDate,
  startOfMonthInTimeZone,
  timeZoneLabel,
  utcMidnight
} from '~/lib/timezone'

const ZONES = [
  'UTC',
  'Asia/Kolkata',
  'America/Los_Angeles',
  'America/New_York',
  'America/Havana',
  'Europe/London',
  'Pacific/Kiritimati',
  'Etc/GMT+12',
  'Australia/Lord_Howe',
  'Pacific/Chatham',
  'Asia/Kathmandu',
  'America/Argentina/Buenos_Aires'
] as const

describe('resolveTimeZone', () => {
  test('keeps multi-segment IANA names', () => {
    expect(resolveTimeZone('America/Argentina/Buenos_Aires')).toBe(
      'America/Argentina/Buenos_Aires'
    )
    expect(resolveTimeZone('America/Indiana/Indianapolis')).toBe(
      'America/Indiana/Indianapolis'
    )
    expect(resolveTimeZone('Etc/GMT+12')).toBe('Etc/GMT+12')
    expect(resolveTimeZone('Etc/GMT-14')).toBe('Etc/GMT-14')
  })

  test('falls back for empty, hostile, and unknown values', () => {
    expect(resolveTimeZone(null)).toBe('UTC')
    expect(resolveTimeZone(undefined)).toBe('UTC')
    expect(resolveTimeZone('')).toBe('UTC')
    expect(resolveTimeZone('Not/AZone')).toBe('UTC')
    expect(resolveTimeZone("UTC'; drop table sales_orders; --")).toBe('UTC')
    expect(resolveTimeZone('Asia/Kolkata) OR 1=1')).toBe('UTC')
  })
})

describe('startOfLocalDate round-trip', () => {
  test('every runtime-supported zone returns the earliest date boundary', () => {
    const keys = [
      '2011-12-30',
      '2024-02-29',
      '2026-03-08',
      '2026-10-04',
      '2026-11-01',
      '2026-12-31'
    ]

    for (const zone of Intl.supportedValuesOf('timeZone')) {
      for (const key of keys) {
        const start = startOfLocalDate(key, zone)
        const previousKey = formatDateKey(new Date(start.getTime() - 1), zone)
        const startKey = formatDateKey(start, zone)

        expect(previousKey < key).toBe(true)
        // A removed calendar day, such as 30 December 2011 in Apia, starts at
        // the first instant after the gap. Every other key round-trips exactly.
        expect(startKey >= key).toBe(true)
      }
    }
  })

  test('every day of a year maps back to itself in every major zone', () => {
    for (const zone of ZONES) {
      for (let month = 1; month <= 12; month++) {
        for (let day = 1; day <= 28; day++) {
          const key = `2026-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
          const start = startOfLocalDate(key, zone)
          expect(formatDateKey(start, zone)).toBe(key)
        }
      }
      for (const key of [
        '2026-01-31',
        '2026-03-31',
        '2026-04-30',
        '2024-02-29',
        '2026-12-31'
      ]) {
        expect(formatDateKey(startOfLocalDate(key, zone), zone)).toBe(key)
      }
    }
  })

  test('fractional-offset zones land on the named local day', () => {
    expect(startOfLocalDate('2026-03-01', 'Asia/Kathmandu').toISOString()).toBe(
      '2026-02-28T18:15:00.000Z'
    )
    expect(
      startOfLocalDate('2026-03-01', 'Pacific/Chatham').toISOString()
    ).toBe('2026-02-28T10:15:00.000Z')
    expect(
      startOfLocalDate('2026-10-04', 'Australia/Lord_Howe').toISOString()
    ).toBe('2026-10-03T13:30:00.000Z')
  })

  test('DST spring-forward and fall-back days still round-trip', () => {
    expect(
      formatDateKey(
        startOfLocalDate('2026-03-08', 'America/New_York'),
        'America/New_York'
      )
    ).toBe('2026-03-08')
    expect(
      formatDateKey(
        startOfLocalDate('2026-11-01', 'America/New_York'),
        'America/New_York'
      )
    ).toBe('2026-11-01')
    expect(
      formatDateKey(
        startOfLocalDate('2026-03-08', 'America/Havana'),
        'America/Havana'
      )
    ).toBe('2026-03-08')
    expect(
      formatDateKey(
        startOfLocalDate('2026-03-29', 'Europe/London'),
        'Europe/London'
      )
    ).toBe('2026-03-29')
  })
})

describe('startOfDayInTimeZone / endOfDayInTimeZone', () => {
  test('start and end bound a half-open local day', () => {
    for (const zone of ZONES) {
      const instant = new Date('2026-06-15T12:00:00.000Z')
      const start = startOfDayInTimeZone(instant, zone)
      const end = endOfDayInTimeZone(instant, zone)
      expect(formatDateKey(start, zone)).toBe(formatDateKey(instant, zone))
      expect(formatDateKey(new Date(end.getTime() - 1), zone)).toBe(
        formatDateKey(instant, zone)
      )
      expect(formatDateKey(end, zone)).not.toBe(formatDateKey(instant, zone))
      expect(instant.getTime()).toBeGreaterThanOrEqual(start.getTime())
      expect(instant.getTime()).toBeLessThan(end.getTime())
    }
  })

  test('an instant just before local midnight belongs to the previous day', () => {
    // 00:00 Kolkata is 18:30 UTC previous day. One ms earlier is still 28 Feb.
    const justBefore = new Date('2026-02-28T18:29:59.999Z')
    expect(formatDateKey(justBefore, 'Asia/Kolkata')).toBe('2026-02-28')
    expect(
      formatDateKey(
        startOfDayInTimeZone(justBefore, 'Asia/Kolkata'),
        'Asia/Kolkata'
      )
    ).toBe('2026-02-28')
  })
})

describe('startOfMonthInTimeZone (monthly order quota bounds)', () => {
  test('46-day jump from month start always lands on the next local first', () => {
    const samples = [
      '2026-01-15T12:00:00.000Z',
      '2026-02-28T20:00:00.000Z',
      '2026-12-31T20:00:00.000Z',
      '2024-02-29T12:00:00.000Z',
      '2026-07-01T00:00:00.000Z'
    ]

    for (const zone of ZONES) {
      for (const iso of samples) {
        const monthStart = startOfMonthInTimeZone(new Date(iso), zone)
        const monthEnd = startOfMonthInTimeZone(
          new Date(monthStart.getTime() + 46 * 86_400_000),
          zone
        )
        const startKey = formatDateKey(monthStart, zone)
        const endKey = formatDateKey(monthEnd, zone)
        expect(startKey.endsWith('-01')).toBe(true)

        const [year = 1970, month = 1] = startKey.split('-').map(Number)
        const nextMonth = month === 12 ? 1 : month + 1
        const nextYear = month === 12 ? year + 1 : year
        const expectedEnd = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`
        expect(endKey).toBe(expectedEnd)
      }
    }
  })

  test('when the UTC year has not turned, a zone ahead still opens January', () => {
    // 20:00 UTC on 31 Dec 2026 is already 1 Jan 2027 on Kiritimati (UTC+14).
    const nye = new Date('2026-12-31T20:00:00.000Z')
    expect(formatDateKey(nye, 'Pacific/Kiritimati')).toBe('2027-01-01')
    expect(
      formatDateKey(
        startOfMonthInTimeZone(nye, 'Pacific/Kiritimati'),
        'Pacific/Kiritimati'
      )
    ).toBe('2027-01-01')
    expect(formatDateKey(startOfMonthInTimeZone(nye, 'UTC'), 'UTC')).toBe(
      '2026-12-01'
    )
  })
})

describe('startOfDaysAgoInTimeZone', () => {
  test('crossing a year boundary keeps whole local days', () => {
    // 12:00 UTC on 1 Jan is already 02:00 on 2 Jan in Kiritimati (UTC+14).
    const jan2Local = new Date('2027-01-01T12:00:00.000Z')
    expect(formatDateKey(jan2Local, 'Pacific/Kiritimati')).toBe('2027-01-02')
    const start = startOfDaysAgoInTimeZone(jan2Local, 'Pacific/Kiritimati', 5)
    expect(formatDateKey(start, 'Pacific/Kiritimati')).toBe('2026-12-28')
  })

  test('counts calendar days, not 24-hour blocks, across spring-forward', () => {
    // After NY spring-forward on 8 March 2026.
    const after = new Date('2026-03-10T16:00:00.000Z')
    const start = startOfDaysAgoInTimeZone(after, 'America/New_York', 5)
    expect(formatDateKey(start, 'America/New_York')).toBe('2026-03-05')
  })
})

describe('calendarDateInTimeZone and picker keys', () => {
  test('picker Date Y/M/D becomes the restaurant local day', () => {
    const picked = new Date(2026, 5, 15)
    expect(dateKeyFromLocalDate(picked)).toBe('2026-06-15')
    for (const zone of [
      'UTC',
      'Asia/Kolkata',
      'America/Los_Angeles',
      'Etc/GMT+12'
    ]) {
      expect(formatDateKey(calendarDateInTimeZone(picked, zone), zone)).toBe(
        '2026-06-15'
      )
    }
  })

  test('localDateFromDateKey round-trips through dateKeyFromLocalDate', () => {
    expect(dateKeyFromLocalDate(localDateFromDateKey('2026-03-01'))).toBe(
      '2026-03-01'
    )
  })
})

describe('isDateKey', () => {
  test('accepts leap days and rejects impossible ones', () => {
    expect(isDateKey('2024-02-29')).toBe(true)
    expect(isDateKey('2025-02-29')).toBe(false)
    expect(isDateKey('2026-04-31')).toBe(false)
    expect(isDateKey('2026-00-10')).toBe(false)
    expect(isDateKey('2026-13-01')).toBe(false)
  })
})

describe('formatDateLabel (chart axis keys)', () => {
  test('formats a YYYY-MM-DD bucket key without shifting the day', () => {
    // Keys are pure restaurant calendar days. They must not be read as UTC
    // midnights and re-rendered in the viewer's zone.
    expect(formatDateLabel('2026-03-01')).toBe('Mar 1')
    expect(formatDateLabel('2026-12-31')).toBe('Dec 31')
    expect(formatDateLabel('2026-01-09')).toBe('Jan 9')
  })

  test('never uses UTC midnight of the key as a local instant', () => {
    // The classic footgun: new Date("YYYY-MM-DD") / ISO UTC midnight + local format.
    const key = '2026-03-01'
    const footgun = new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric'
    }).format(new Date(`${key}T00:00:00.000Z`))

    // Under zones behind UTC the footgun is a day early. The helper must still
    // show March 1. Under zones ahead/UTC the footgun may match by accident.
    expect(formatDateLabel(key)).toBe('Mar 1')
    if (new Date(`${key}T00:00:00.000Z`).getDate() !== 1) {
      expect(footgun).not.toBe('Mar 1')
    }
  })

  test('passes through unparseable labels', () => {
    expect(formatDateLabel('not-a-day')).toBe('not-a-day')
  })
})

describe('formatNumber', () => {
  test('groups a count with the runtime locale', () => {
    expect(formatNumber(1234)).toMatch(/1.?234/)
    expect(formatNumber(0)).toBe('0')
  })
})

describe('formatDate family', () => {
  const lateDinner = new Date('2026-01-10T20:00:00.000Z')

  test('nullish and invalid inputs render as a dash', () => {
    expect(formatDate(null)).toBe('-')
    expect(formatDate(undefined)).toBe('-')
    expect(formatDate(new Date(Number.NaN))).toBe('-')
    expect(formatDateTime(new Date(Number.NaN))).toBe('-')
    expect(formatTime(new Date(Number.NaN))).toBe('-')
  })

  test('restaurant zone overrides the viewer local day', () => {
    expect(
      formatDate(lateDinner, { short: true, timeZone: 'Asia/Kolkata' })
    ).toBe('Jan 11, 2026')
    expect(formatDate(lateDinner, { short: true, timeZone: 'UTC' })).toBe(
      'Jan 10, 2026'
    )
  })

  test('compact date and time includes the restaurant zone label', () => {
    expect(
      formatDate(lateDinner, {
        short: true,
        noYear: true,
        time: true,
        timeZone: 'Asia/Kolkata'
      })
    ).toBe('Jan 11 at 01:30 AM GMT+5:30')
  })

  test('formatDateTime always names the zone it rendered in', () => {
    const text = formatDateTime(lateDinner, { timeZone: 'America/New_York' })
    expect(text).toMatch(/EST|EDT/)
    expect(text).toContain('2026')
  })
})

describe('getGranularity', () => {
  test('custom half-open ranges switch to week after 31 inclusive days', () => {
    const day31 = resolveDashboardRange({
      preset: 'custom',
      fromKey: '2026-01-01',
      toKey: '2026-01-31',
      timeZone: 'UTC'
    })
    const day32 = resolveDashboardRange({
      preset: 'custom',
      fromKey: '2026-01-01',
      toKey: '2026-02-01',
      timeZone: 'UTC'
    })

    expect(getGranularity(day31.from, day31.to, 'UTC')).toBe('day')
    expect(buildBucketKeys(day31.from, day31.to, 'day', 'UTC')).toHaveLength(31)

    expect(getGranularity(day32.from, day32.to, 'UTC')).toBe('week')
    expect(buildBucketKeys(day32.from, day32.to, 'day', 'UTC')).toHaveLength(32)
  })

  test('uses the restaurant calendar, not the server one', () => {
    // from and to straddle a UTC day boundary that is a single Kolkata day.
    const from = new Date('2026-01-10T18:30:00.000Z') // 11 Jan 00:00 IST
    const to = new Date('2026-01-11T18:29:59.000Z') // still 11 Jan IST
    expect(getGranularity(from, to, 'Asia/Kolkata')).toBe('day')
    expect(
      buildBucketKeys(from, new Date(to.getTime() + 1), 'day', 'Asia/Kolkata')
    ).toEqual(['2026-01-11'])
  })

  test('counts every touched day when the end is not midnight', () => {
    const from = new Date('2026-01-01T00:00:00.000Z')
    const to = new Date('2026-02-01T12:00:00.000Z')

    expect(buildBucketKeys(from, to, 'day', 'UTC')).toHaveLength(32)
    expect(getGranularity(from, to, 'UTC')).toBe('week')
  })
})

describe('getPreviousRange', () => {
  test('previous window has the same number of restaurant days as the current', () => {
    for (const zone of [
      'UTC',
      'Asia/Kolkata',
      'America/New_York',
      'America/Los_Angeles',
      'America/Havana'
    ]) {
      for (const len of [1, 3, 7, 14, 30, 31]) {
        const fromKey = '2026-03-15'
        const end = new Date(Date.UTC(2026, 2, 15 + len - 1))
        const toKey = end.toISOString().slice(0, 10)
        const current = resolveDashboardRange({
          preset: 'custom',
          fromKey,
          toKey,
          timeZone: zone
        })
        const prev = getPreviousRange(current.from, current.to, zone)
        expect(buildBucketKeys(prev.from, prev.to, 'day', zone)).toHaveLength(
          buildBucketKeys(current.from, current.to, 'day', zone).length
        )
      }
    }
  })

  test('a window after spring-forward still compares against the same number of days', () => {
    // Current range is fully in PDT. The previous equal-ms window used to
    // start on 7 March and pick up an eighth calendar day.
    const current = resolveDashboardRange({
      preset: 'custom',
      fromKey: '2026-03-15',
      toKey: '2026-03-21',
      timeZone: 'America/Los_Angeles'
    })
    const prev = getPreviousRange(
      current.from,
      current.to,
      'America/Los_Angeles'
    )
    expect(
      buildBucketKeys(current.from, current.to, 'day', 'America/Los_Angeles')
    ).toHaveLength(7)
    expect(
      buildBucketKeys(prev.from, prev.to, 'day', 'America/Los_Angeles')
    ).toEqual([
      '2026-03-08',
      '2026-03-09',
      '2026-03-10',
      '2026-03-11',
      '2026-03-12',
      '2026-03-13',
      '2026-03-14'
    ])
  })

  test('previous window ends where the current one starts', () => {
    const current = resolveDashboardRange({
      preset: 'custom',
      fromKey: '2026-03-01',
      toKey: '2026-03-07',
      timeZone: 'Asia/Kolkata'
    })
    const prev = getPreviousRange(current.from, current.to, 'Asia/Kolkata')
    expect(prev.to.toISOString()).toBe(current.from.toISOString())
    expect(buildBucketKeys(prev.from, prev.to, 'day', 'Asia/Kolkata')).toEqual([
      '2026-02-22',
      '2026-02-23',
      '2026-02-24',
      '2026-02-25',
      '2026-02-26',
      '2026-02-27',
      '2026-02-28'
    ])
  })

  test('a partial today compares with the same clock window yesterday', () => {
    const current = resolveDashboardRange({
      preset: '1d',
      timeZone: 'UTC',
      now: new Date('2026-03-15T10:00:00.000Z')
    })
    const prev = getPreviousRange(current.from, current.to, 'UTC')

    expect(current.from.toISOString()).toBe('2026-03-15T00:00:00.000Z')
    expect(current.to.toISOString()).toBe('2026-03-15T10:00:00.000Z')
    expect(prev.from.toISOString()).toBe('2026-03-14T00:00:00.000Z')
    expect(prev.to.toISOString()).toBe('2026-03-14T10:00:00.000Z')
  })

  test('a partial multi-day preset keeps the same elapsed clock window', () => {
    const current = resolveDashboardRange({
      preset: '7d',
      timeZone: 'Asia/Kolkata',
      now: new Date('2026-03-15T04:30:00.000Z') // 10:00 IST
    })
    const prev = getPreviousRange(current.from, current.to, 'Asia/Kolkata')

    expect(current.from.toISOString()).toBe('2026-03-08T18:30:00.000Z')
    expect(current.to.toISOString()).toBe('2026-03-15T04:30:00.000Z')
    expect(prev.from.toISOString()).toBe('2026-03-01T18:30:00.000Z')
    expect(prev.to.toISOString()).toBe('2026-03-08T04:30:00.000Z')
  })

  test('an arbitrary instant range shifts both endpoints by the day count', () => {
    const from = new Date('2026-01-10T12:00:00.000Z')
    const to = new Date('2026-01-11T12:00:00.000Z')
    const prev = getPreviousRange(from, to, 'UTC')

    expect(buildBucketKeys(from, to, 'day', 'UTC')).toEqual([
      '2026-01-10',
      '2026-01-11'
    ])
    expect(prev.from.toISOString()).toBe('2026-01-08T12:00:00.000Z')
    expect(prev.to.toISOString()).toBe('2026-01-09T12:00:00.000Z')
    expect(buildBucketKeys(prev.from, prev.to, 'day', 'UTC')).toEqual([
      '2026-01-08',
      '2026-01-09'
    ])
  })

  test('an empty range collapses to the start instant', () => {
    const from = new Date('2026-01-10T12:00:00.000Z')
    const prev = getPreviousRange(from, from, 'UTC')
    expect(prev.from.toISOString()).toBe(from.toISOString())
    expect(prev.to.toISOString()).toBe(from.toISOString())
    expect(prev.from).not.toBe(from)
  })
})

describe('buildBucketKeys', () => {
  test('year-end custom range covers both years', () => {
    const range = resolveDashboardRange({
      preset: 'custom',
      fromKey: '2026-12-30',
      toKey: '2027-01-02',
      timeZone: 'Pacific/Kiritimati'
    })
    expect(
      buildBucketKeys(range.from, range.to, 'day', 'Pacific/Kiritimati')
    ).toEqual(['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'])
  })

  test('zeroFill leaves every key present even when the query is empty', () => {
    const keys = ['2026-03-01', '2026-03-02', '2026-03-03']
    expect(zeroFill(keys, [])).toEqual([
      { date: '2026-03-01', value: 0 },
      { date: '2026-03-02', value: 0 },
      { date: '2026-03-03', value: 0 }
    ])
    expect(zeroFill(keys, [{ bucket: '2026-03-02', value: '4.5' }])).toEqual([
      { date: '2026-03-01', value: 0 },
      { date: '2026-03-02', value: 4.5 },
      { date: '2026-03-03', value: 0 }
    ])
  })

  test('rejects inverted ranges before allocating', () => {
    expect(() =>
      assertDashboardDateRange(
        new Date('2026-03-10T00:00:00.000Z'),
        new Date('2026-03-01T00:00:00.000Z')
      )
    ).toThrow(RangeError)
  })
})

describe('pctDelta', () => {
  test('handles zero baselines without NaN', () => {
    expect(pctDelta(0, 0)).toBe(0)
    expect(pctDelta(5, 0)).toBeNull()
    expect(pctDelta(15, 10)).toBe(50)
  })
})

describe('timeZoneLabel', () => {
  test('returns a short label for common zones', () => {
    const winter = new Date('2026-01-10T20:00:00.000Z')
    expect(timeZoneLabel('UTC', winter)).toBe('UTC')
    expect(timeZoneLabel('Asia/Kolkata', winter)).toMatch(/GMT|IST/)
    expect(timeZoneLabel('Not/AZone', winter)).toBe('UTC')
  })
})

describe('utcMidnight', () => {
  test('anchors a date key at UTC midnight', () => {
    expect(new Date(utcMidnight('2026-03-01')).toISOString()).toBe(
      '2026-03-01T00:00:00.000Z'
    )
  })
})

describe('invalid instants', () => {
  test('formatDateKey rejects an invalid instant instead of inventing a day', () => {
    expect(() => formatDateKey(new Date(Number.NaN), 'UTC')).toThrow(RangeError)
  })

  test('calendar helpers reject invalid dates instead of normalizing them', () => {
    expect(() => utcMidnight('2026-02-30')).toThrow(RangeError)
    expect(() => startOfLocalDate('not-a-day', 'UTC')).toThrow(RangeError)
    expect(() => localDateFromDateKey('2026-13-01')).toThrow(RangeError)
    expect(() => dateKeyFromLocalDate(new Date(Number.NaN))).toThrow(RangeError)
  })

  test('day offsets must be non-negative whole calendar days', () => {
    const instant = new Date('2026-03-01T00:00:00.000Z')
    expect(() => startOfDaysAgoInTimeZone(instant, 'UTC', -1)).toThrow(
      RangeError
    )
    expect(() => startOfDaysAgoInTimeZone(instant, 'UTC', 1.5)).toThrow(
      RangeError
    )
  })
})
