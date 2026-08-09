/**
 * Timezone primitives shared by the server and the browser.
 *
 * Every restaurant surface renders in the restaurant's own zone rather than the
 * viewer's, so a manager checking last night's covers from another country sees
 * the same dates and totals as the person standing at the till. These helpers
 * are the single definition of what "local" means for a restaurant; they are
 * dependency-free so client bundles can use them too.
 */

const DAY_MS = 86_400_000

/**
 * Narrow an arbitrary string to an IANA time zone, falling back to UTC.
 *
 * Values reach this from `restaurants.timezone` and are inlined into SQL by
 * the dashboard aggregation, so this is the boundary that keeps an unusable or
 * hostile value out of the query.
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
  if (!Number.isFinite(instant.getTime())) {
    throw new RangeError('Date must be valid')
  }

  const parts = partsFormatter(timeZone).formatToParts(instant)
  const read = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find(p => p.type === type)?.value ?? 0)

  return {
    year: read('year'),
    month: read('month'),
    day: read('day'),
    // Intl renders midnight as hour 24 under some hour-cycle handling.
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

/** Parse a `YYYY-MM-DD` key into the matching UTC midnight, in milliseconds. */
export function utcMidnight(key: string): number {
  const [year = 1970, month = 1, day = 1] = key.split('-').map(Number)
  return Date.UTC(year, month - 1, day)
}

/**
 * The instant at which the local day named by `key` (`YYYY-MM-DD`) begins in
 * `timeZone`.
 *
 * Converting a calendar date to an instant has to start from the date itself.
 * Reading it as a UTC instant first and asking which local day that lands in
 * lands a day early for every zone behind UTC.
 *
 * Calendar days in URLs and pickers must stay as plain `YYYY-MM-DD` strings and
 * enter the system through this function. Never carry a calendar day in a
 * `Date` (for example via `parseAsIsoDate`): UTC midnight plus local getters
 * shifts the day for every viewer outside UTC.
 */
export function startOfLocalDate(key: string, timeZone: string): Date {
  const tz = resolveTimeZone(timeZone)
  const localMidnight = utcMidnight(key)

  // Two candidates, using the offset either side of a transition. They agree on
  // an ordinary day. On the day clocks go forward they differ, and the later
  // one is right: where a zone shifts at midnight the hour 00:00 never happens,
  // and taking the earlier candidate would put the start of the day inside the
  // previous one. Where clocks go back and midnight happens twice, both land on
  // the first occurrence, which is the longer and more useful day.
  const first = localMidnight - offsetMs(new Date(localMidnight), tz)
  const second = localMidnight - offsetMs(new Date(first), tz)

  return new Date(Math.max(first, second))
}

/** True when `value` is a real Gregorian `YYYY-MM-DD` calendar day. */
export function isDateKey(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year = 0, month = 0, day = 0] = value.split('-').map(Number)
  const probe = new Date(Date.UTC(year, month - 1, day))
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  )
}

/**
 * Read the calendar day a date picker produced.
 *
 * Pickers hand back a naive local `Date` (year/month/day only). The day the
 * user tapped is in the local getters, not in `toISOString()`, which rewrites
 * the day for every zone ahead of UTC.
 */
export function dateKeyFromLocalDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

/**
 * Build a naive local `Date` for a calendar day key, suitable for date pickers.
 * The clock is midnight in the viewer's zone; only the Y/M/D matter.
 */
export function localDateFromDateKey(key: string): Date {
  const [year = 1970, month = 1, day = 1] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/**
 * The instant at which the calendar day containing `instant` began in
 * `timeZone`. Used for "today" boundaries, which must roll over at the
 * restaurant's local midnight rather than the server's or the viewer's.
 */
export function startOfDayInTimeZone(instant: Date, timeZone: string): Date {
  return startOfLocalDate(formatDateKey(instant, timeZone), timeZone)
}

/**
 * Move a `YYYY-MM-DD` key by whole calendar days.
 *
 * Stepping on UTC-anchored midnights keeps every step exactly 24 hours, so a
 * DST change inside the span cannot shift which calendar day this lands on.
 */
function shiftDateKey(key: string, days: number): string {
  return new Date(utcMidnight(key) + days * DAY_MS).toISOString().slice(0, 10)
}

/** Start of the local day `days` before the one containing `instant`. */
export function startOfDaysAgoInTimeZone(
  instant: Date,
  timeZone: string,
  days: number
): Date {
  const key = shiftDateKey(formatDateKey(instant, timeZone), -days)
  return startOfLocalDate(key, timeZone)
}

/**
 * The instant at which the calendar day containing `instant` ends in
 * `timeZone`, meaning the start of the next local day. Ranges are half-open, so
 * this is the exclusive upper bound of the day.
 */
export function endOfDayInTimeZone(instant: Date, timeZone: string): Date {
  const key = shiftDateKey(formatDateKey(instant, timeZone), 1)
  return startOfLocalDate(key, timeZone)
}

/**
 * The instant at which the calendar month containing `instant` began in
 * `timeZone`. Monthly quotas reset on the restaurant's calendar, not the
 * server's.
 */
export function startOfMonthInTimeZone(instant: Date, timeZone: string): Date {
  const [year, month] = formatDateKey(instant, timeZone).split('-')
  return startOfLocalDate(`${year}-${month}-01`, timeZone)
}

/**
 * Shift a naive calendar date, such as one produced by a date picker in the
 * viewer's zone, onto the equivalent local day in `timeZone`.
 *
 * A picker hands back "3 March" as local midnight for whoever is looking at it.
 * What the user meant is the restaurant's 3 March, which is a different instant.
 *
 * Only call this with a true picker `Date` (local Y/M/D). Do not pass a Date
 * that came from parsing a URL as UTC midnight; keep the URL day as a string
 * and use {@link startOfLocalDate} instead.
 */
export function calendarDateInTimeZone(date: Date, timeZone: string): Date {
  return startOfLocalDate(dateKeyFromLocalDate(date), timeZone)
}

/**
 * Short label for a zone at a given instant, such as `IST` or `GMT+5:30`.
 * Shown next to timestamps so a viewer in another zone is not misled.
 */
export function timeZoneLabel(timeZone: string, at: Date = new Date()): string {
  const tz = resolveTimeZone(timeZone)

  // Cached because the zone picker labels every zone the runtime knows about,
  // which is several hundred formatters if each call builds its own.
  let formatter = labelCache.get(tz)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: tz,
      timeZoneName: 'short'
    })
    labelCache.set(tz, formatter)
  }

  const parts = formatter.formatToParts(at)
  return parts.find(part => part.type === 'timeZoneName')?.value ?? tz
}

const labelCache = new Map<string, Intl.DateTimeFormat>()
