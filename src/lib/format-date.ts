import { resolveTimeZone, timeZoneLabel } from '~/lib/timezone'

export type DateFormatOptions = {
  /** Abbreviated month ("Jan") instead of the full name. */
  short?: boolean
  /** Append the time of day. */
  time?: boolean
  /** Drop the year. */
  noYear?: boolean
  /**
   * Render in this IANA zone instead of the viewer's.
   *
   * Every restaurant surface passes the restaurant's zone, so an owner abroad
   * reads the same timestamps as the staff on the floor. Leave it unset for
   * account and platform surfaces, which belong to the viewer rather than to
   * any one restaurant.
   */
  timeZone?: string
}

function asValidDate(
  date: Date | string | number | null | undefined
): Date | null {
  if (date == null) return null
  const instant = new Date(date)
  return Number.isFinite(instant.getTime()) ? instant : null
}

/**
 * Date and time are formatted as separate parts and joined with a fixed
 * " at ", because the connector ICU inserts between them changed across
 * versions (", " in ICU 72 and later, " at " before that). Bun, Node, and each
 * browser ship different ICU data, so a single `toLocaleString` call renders
 * differently per viewer.
 */
function joinDateAndTime(
  instant: Date,
  dateOptions: Intl.DateTimeFormatOptions,
  timeOptions: Intl.DateTimeFormatOptions,
  timeZone: string | undefined
): string {
  const zone = timeZone ? { timeZone } : {}
  const datePart = instant.toLocaleDateString('en-US', {
    ...dateOptions,
    ...zone
  })
  const timePart = instant.toLocaleTimeString('en-US', {
    ...timeOptions,
    ...zone
  })
  const joined = `${datePart} at ${timePart}`
  return timeZone ? `${joined} ${timeZoneLabel(timeZone, instant)}` : joined
}

/**
 * Formats a date as a localized `en-US` string. Compact timestamps include the
 * supplied zone label so a remote reader can identify the rendered clock.
 * Returns `-` for no date.
 */
export const formatDate = (
  date: Date | string | number | null | undefined,
  options?: DateFormatOptions
): string => {
  const instant = asValidDate(date)
  if (!instant) return '-'

  const timeZone = options?.timeZone
    ? resolveTimeZone(options.timeZone)
    : undefined
  const dateOptions: Intl.DateTimeFormatOptions = {
    ...(options?.noYear ? {} : { year: 'numeric' }),
    month: options?.short ? 'short' : 'long',
    day: 'numeric'
  }

  if (!options?.time) {
    return instant.toLocaleDateString('en-US', {
      ...dateOptions,
      ...(timeZone ? { timeZone } : {})
    })
  }

  return joinDateAndTime(
    instant,
    dateOptions,
    { hour: '2-digit', minute: '2-digit' },
    timeZone
  )
}

/**
 * Date and time together, for detail views: "March 3, 2026 at 8:15 PM IST".
 * The zone label is appended whenever a zone is given, since the reader may
 * not be in it.
 */
export const formatDateTime = (
  date: Date | string | number | null | undefined,
  options?: { timeZone?: string; short?: boolean }
): string => {
  const instant = asValidDate(date)
  if (!instant) return '-'

  const timeZone = options?.timeZone
    ? resolveTimeZone(options.timeZone)
    : undefined

  return joinDateAndTime(
    instant,
    {
      year: 'numeric',
      month: options?.short ? 'short' : 'long',
      day: 'numeric'
    },
    { hour: 'numeric', minute: '2-digit' },
    timeZone
  )
}

/** Time of day only, for dense rows and live tickers. */
export const formatTime = (
  date: Date | string | number | null | undefined,
  options?: { timeZone?: string; seconds?: boolean }
): string => {
  const instant = asValidDate(date)
  if (!instant) return '-'

  return instant.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    ...(options?.seconds ? { second: '2-digit' } : {}),
    ...(options?.timeZone
      ? { timeZone: resolveTimeZone(options.timeZone) }
      : {})
  })
}
