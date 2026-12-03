import { describe, expect, test } from 'bun:test'
import { formatDate, formatDateTime, formatTime } from '~/lib/format-date'
import {
  calendarDateInTimeZone,
  endOfDayInTimeZone,
  formatDateKey,
  shiftInstantByCalendarDays,
  startOfDayInTimeZone,
  startOfDaysAgoInTimeZone,
  startOfLocalDate,
  startOfMonthInTimeZone,
  timeZoneLabel
} from '~/lib/timezone'

// 01:30 on 11 January in Kolkata, 20:00 on 10 January in UTC.
const LATE_DINNER = new Date('2026-01-10T20:00:00.000Z')

describe('shiftInstantByCalendarDays', () => {
  test('rejects a non-integer day count', () => {
    expect(() => shiftInstantByCalendarDays(LATE_DINNER, 'UTC', 1.5)).toThrow(
      'Days must be an integer'
    )
  })

  test('returns a copy when the shift is zero', () => {
    const shifted = shiftInstantByCalendarDays(LATE_DINNER, 'UTC', 0)
    expect(shifted.toISOString()).toBe(LATE_DINNER.toISOString())
    expect(shifted).not.toBe(LATE_DINNER)
  })
})

describe('endOfDayInTimeZone', () => {
  test('returns the following local midnight', () => {
    expect(endOfDayInTimeZone(LATE_DINNER, 'Asia/Kolkata').toISOString()).toBe(
      '2026-01-11T18:30:00.000Z'
    )
    expect(endOfDayInTimeZone(LATE_DINNER, 'UTC').toISOString()).toBe(
      '2026-01-11T00:00:00.000Z'
    )
  })

  test('a day shortened by DST still ends at the right instant', () => {
    // 8 March 2026 in New York is 23 hours long.
    const springForward = new Date('2026-03-08T12:00:00.000Z')
    expect(
      endOfDayInTimeZone(springForward, 'America/New_York').toISOString()
    ).toBe('2026-03-09T04:00:00.000Z')
  })

  test('a day lengthened by DST still ends at the right instant', () => {
    // 1 November 2026 in New York is 25 hours long.
    const fallBack = new Date('2026-11-01T12:00:00.000Z')
    expect(endOfDayInTimeZone(fallBack, 'America/New_York').toISOString()).toBe(
      '2026-11-02T05:00:00.000Z'
    )
  })
})

/**
 * Daylight saving is where every date helper breaks. These use zones that shift
 * at awkward moments: Havana and Santiago move their clocks at midnight, so the
 * hour 00:00 either never happens or happens twice, and Lord Howe shifts by
 * thirty minutes rather than an hour.
 */
describe('daylight saving', () => {
  const localTime = (instant: Date, timeZone: string) =>
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      dateStyle: 'short',
      timeStyle: 'short'
    }).format(instant)

  const dayLengthHours = (instant: Date, timeZone: string) =>
    (endOfDayInTimeZone(instant, timeZone).getTime() -
      startOfDayInTimeZone(instant, timeZone).getTime()) /
    3_600_000

  test('a day whose midnight never happens starts at the transition', () => {
    // Havana goes straight from 23:59 on 7 March to 01:00 on the 8th. Taking
    // the offset before the shift would start the day at 23:00 on the 7th.
    const havana = new Date('2026-03-08T12:00:00.000Z')
    const start = startOfDayInTimeZone(havana, 'America/Havana')

    expect(start.toISOString()).toBe('2026-03-08T05:00:00.000Z')
    expect(localTime(start, 'America/Havana')).toBe('08/03/2026, 01:00')

    // Santiago shifts at 24:00, which skips midnight on the following day.
    const santiago = new Date('2026-09-06T12:00:00.000Z')
    expect(
      localTime(
        startOfDayInTimeZone(santiago, 'America/Santiago'),
        'America/Santiago'
      )
    ).toBe('06/09/2026, 01:00')
  })

  test('a day whose midnight happens twice starts at the first one', () => {
    // Havana rewinds 01:00 to 00:00 on 2 November 2025, so the hour repeats.
    // Cuba skips the change in November 2026, so this uses the year before.
    const instant = new Date('2025-11-02T12:00:00.000Z')
    const start = startOfDayInTimeZone(instant, 'America/Havana')

    expect(start.toISOString()).toBe('2025-11-02T04:00:00.000Z')
    expect(localTime(start, 'America/Havana')).toBe('02/11/2025, 00:00')
  })

  test('a transition at midnight does not skip the first valid hour', () => {
    // Nuuk advances at local midnight. Both 00:00 and 01:00 map to the named
    // day through different offsets, so choosing the later candidate loses the
    // first hour from every range that starts on this day.
    const instant = new Date('2026-03-29T12:00:00.000Z')
    const start = startOfDayInTimeZone(instant, 'America/Godthab')

    expect(start.toISOString()).toBe('2026-03-29T01:00:00.000Z')
    expect(localTime(start, 'America/Godthab')).toBe('29/03/2026, 00:00')
  })

  test('a calendar day removed by an offset change resolves after the gap', () => {
    // Samoa moved across the date line and skipped 30 December 2011. There is
    // no instant inside that local day, so the compatible boundary is the
    // first instant of the 31st.
    const start = startOfLocalDate('2011-12-30', 'Pacific/Apia')

    expect(start.toISOString()).toBe('2011-12-30T10:00:00.000Z')
    expect(formatDateKey(start, 'Pacific/Apia')).toBe('2011-12-31')
    expect(formatDateKey(new Date(start.getTime() - 1), 'Pacific/Apia')).toBe(
      '2011-12-29'
    )
  })

  test('day length follows the transition', () => {
    expect(
      dayLengthHours(new Date('2026-03-08T12:00:00.000Z'), 'America/New_York')
    ).toBe(23)
    expect(
      dayLengthHours(new Date('2026-11-01T12:00:00.000Z'), 'America/New_York')
    ).toBe(25)
    expect(
      dayLengthHours(new Date('2026-03-08T12:00:00.000Z'), 'America/Havana')
    ).toBe(23)
    expect(
      dayLengthHours(new Date('2025-11-02T12:00:00.000Z'), 'America/Havana')
    ).toBe(25)
    // Lord Howe shifts by half an hour, not a whole one.
    expect(
      dayLengthHours(
        new Date('2026-10-04T12:00:00.000Z'),
        'Australia/Lord_Howe'
      )
    ).toBe(23.5)
    // A zone that never shifts is unaffected by any of this.
    expect(
      dayLengthHours(new Date('2026-03-08T12:00:00.000Z'), 'Asia/Kolkata')
    ).toBe(24)
  })

  test('a month beginning on a transition day still starts at midnight', () => {
    // 1 November is the 25-hour day in New York.
    const november = startOfMonthInTimeZone(
      new Date('2026-11-15T12:00:00.000Z'),
      'America/New_York'
    )
    expect(november.toISOString()).toBe('2026-11-01T04:00:00.000Z')
    expect(localTime(november, 'America/New_York')).toBe('01/11/2026, 00:00')
  })

  test('picking a day whose midnight never happens still selects that day', () => {
    const picked = calendarDateInTimeZone(
      new Date(2026, 2, 8),
      'America/Havana'
    )

    expect(localTime(picked, 'America/Havana')).toBe('08/03/2026, 01:00')
    expect(formatDateKey(picked, 'America/Havana')).toBe('2026-03-08')
  })

  test('counting back across a transition keeps whole local days', () => {
    // Clocks went back on 1 November, so this span is 6 days and 145 hours.
    const instant = new Date('2026-11-02T04:30:00.000Z')
    const start = startOfDaysAgoInTimeZone(instant, 'America/New_York', 6)

    expect(formatDateKey(instant, 'America/New_York')).toBe('2026-11-01')
    expect(formatDateKey(start, 'America/New_York')).toBe('2026-10-26')
  })

  test('formatted times carry the zone label in force at the instant', () => {
    const winter = new Date('2026-01-10T20:00:00.000Z')
    const summer = new Date('2026-07-10T20:00:00.000Z')

    expect(formatDateTime(winter, { timeZone: 'America/New_York' })).toContain(
      'EST'
    )
    expect(formatDateTime(summer, { timeZone: 'America/New_York' })).toContain(
      'EDT'
    )
  })
})

describe('startOfDaysAgoInTimeZone', () => {
  // 21:00 on 9 March in New York, already 10 March in UTC.
  const evening = new Date('2026-03-10T02:00:00.000Z')

  test('counts back in local calendar days', () => {
    expect(
      startOfDaysAgoInTimeZone(evening, 'America/New_York', 6).toISOString()
    ).toBe('2026-03-03T05:00:00.000Z')
    expect(
      startOfDaysAgoInTimeZone(evening, 'Etc/GMT+12', 6).toISOString()
    ).toBe('2026-03-03T12:00:00.000Z')
  })

  test('a DST change inside the span does not shift the day', () => {
    // 00:30 on 9 March in New York, just after clocks moved forward on the 8th.
    // The span is 6 calendar days but only 143 hours, so subtracting fixed
    // 24-hour blocks slips back past midnight and lands on 2 March.
    const justAfterMidnight = new Date('2026-03-09T04:30:00.000Z')
    const start = startOfDaysAgoInTimeZone(
      justAfterMidnight,
      'America/New_York',
      6
    )

    expect(formatDateKey(start, 'America/New_York')).toBe('2026-03-03')
    expect(start.toISOString()).toBe('2026-03-03T05:00:00.000Z')
  })

  test('zero days back is the start of today', () => {
    expect(
      startOfDaysAgoInTimeZone(evening, 'America/New_York', 0).toISOString()
    ).toBe(startOfDayInTimeZone(evening, 'America/New_York').toISOString())
  })
})

describe('startOfMonthInTimeZone', () => {
  test('is the local first of the month, not the UTC one', () => {
    // 19:00 UTC on 31 January is already 1 February in Kolkata.
    const turnOfMonth = new Date('2026-01-31T19:00:00.000Z')
    expect(
      startOfMonthInTimeZone(turnOfMonth, 'Asia/Kolkata').toISOString()
    ).toBe('2026-01-31T18:30:00.000Z')
    expect(startOfMonthInTimeZone(turnOfMonth, 'UTC').toISOString()).toBe(
      '2026-01-01T00:00:00.000Z'
    )
  })

  test('a zone behind UTC starts on its own first, not the day before', () => {
    // Deriving the month start from a UTC instant lands a day early here,
    // because 1 February in UTC is still 31 January at UTC-12.
    const midMonth = new Date('2026-02-15T00:00:00.000Z')

    expect(startOfMonthInTimeZone(midMonth, 'Etc/GMT+12').toISOString()).toBe(
      '2026-02-01T12:00:00.000Z'
    )
    expect(
      startOfMonthInTimeZone(midMonth, 'America/Los_Angeles').toISOString()
    ).toBe('2026-02-01T08:00:00.000Z')
  })
})

describe('calendarDateInTimeZone', () => {
  test('reads a naive picked date as the restaurant local day', () => {
    // What a date picker hands back for "3 March", whatever zone it renders in.
    const picked = new Date(2026, 2, 3)

    expect(calendarDateInTimeZone(picked, 'Asia/Kolkata').toISOString()).toBe(
      '2026-03-02T18:30:00.000Z'
    )
    expect(calendarDateInTimeZone(picked, 'UTC').toISOString()).toBe(
      '2026-03-03T00:00:00.000Z'
    )
  })

  test('a zone behind UTC keeps the day the user picked', () => {
    const picked = new Date(2026, 2, 3)

    expect(
      calendarDateInTimeZone(picked, 'America/Los_Angeles').toISOString()
    ).toBe('2026-03-03T08:00:00.000Z')
    expect(calendarDateInTimeZone(picked, 'Etc/GMT+12').toISOString()).toBe(
      '2026-03-03T12:00:00.000Z'
    )
  })
})

describe('timeZoneLabel', () => {
  test('names the zone so a viewer elsewhere is not misled', () => {
    expect(timeZoneLabel('Asia/Kolkata', LATE_DINNER)).toBe('GMT+5:30')
    expect(timeZoneLabel('UTC', LATE_DINNER)).toBe('UTC')
  })

  test('reflects daylight saving at the given instant', () => {
    const winter = timeZoneLabel('America/New_York', LATE_DINNER)
    const summer = timeZoneLabel(
      'America/New_York',
      new Date('2026-07-10T20:00:00.000Z')
    )
    expect(winter).toBe('EST')
    expect(summer).toBe('EDT')
  })
})

describe('date formatting', () => {
  test('renders the restaurant local date, not the viewer local one', () => {
    expect(
      formatDate(LATE_DINNER, { short: true, timeZone: 'Asia/Kolkata' })
    ).toBe('Jan 11, 2026')
    expect(formatDate(LATE_DINNER, { short: true, timeZone: 'UTC' })).toBe(
      'Jan 10, 2026'
    )
  })

  test('formatDateTime names the zone it rendered in', () => {
    expect(formatDateTime(LATE_DINNER, { timeZone: 'Asia/Kolkata' })).toBe(
      'January 11, 2026 at 1:30 AM GMT+5:30'
    )
  })

  test('formatTime follows the zone too', () => {
    expect(formatTime(LATE_DINNER, { timeZone: 'Asia/Kolkata' })).toBe(
      '01:30 AM'
    )
    expect(formatTime(LATE_DINNER, { timeZone: 'UTC' })).toBe('08:00 PM')
  })

  test('an unusable zone renders in UTC rather than throwing', () => {
    expect(
      formatDate(LATE_DINNER, { short: true, timeZone: 'Not/AZone' })
    ).toBe('Jan 10, 2026')
  })

  test('no zone leaves the viewer local rendering alone', () => {
    expect(formatDate(null)).toBe('-')
    expect(formatDateTime(undefined)).toBe('-')
    expect(formatTime(null)).toBe('-')
  })
})
