/**
 * Pure dashboard date-range resolution.
 *
 * The React hook in `use-dashboard-range` is a thin wrapper over these helpers
 * plus nuqs URL state. Keeping the math free of React and of `Date`-as-day
 * carriers means tests can pin calendar days under any process TZ.
 */

import {
  endOfDayInTimeZone,
  isDateKey,
  resolveTimeZone,
  startOfDaysAgoInTimeZone,
  startOfLocalDate
} from '~/lib/timezone'

export const RANGE_PRESETS = ['1d', '7d', '30d', '90d', 'custom'] as const
export type RangePreset = (typeof RANGE_PRESETS)[number]

export const PRESET_LABELS: Record<RangePreset, string> = {
  '1d': 'Today',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  custom: 'Custom range'
}

/** Presets shown as date-range buttons. The custom range has its own tab. */
export const QUICK_PRESETS: RangePreset[] = ['1d', '7d', '30d', '90d']

export type ResolveDashboardRangeInput = {
  preset: RangePreset
  /** Inclusive start calendar day (`YYYY-MM-DD`), restaurant-local. */
  fromKey?: string | null
  /** Inclusive end calendar day (`YYYY-MM-DD`), restaurant-local. */
  toKey?: string | null
  timeZone: string
  /** Pin "now" so presets are deterministic in tests. */
  now?: Date
}

export type ResolvedDashboardRange = {
  from: Date
  to: Date
  fromISO: string
  toISO: string
}

/**
 * Resolve a dashboard preset or custom calendar range to half-open instants
 * `[from, to)` in `timeZone`.
 *
 * Custom days stay as plain `YYYY-MM-DD` keys until this call. Converting them
 * through a `Date` (for example `parseAsIsoDate`) shifts the day for viewers
 * outside UTC.
 */
export function resolveDashboardRange(
  input: ResolveDashboardRangeInput
): ResolvedDashboardRange {
  const zone = resolveTimeZone(input.timeZone)
  const now = input.now ?? new Date()

  /**
   * Midnight of the local day `days` calendar days back, counting today as the
   * first. "Last 7 days" is therefore today plus the six before it.
   */
  const startOfDaysAgo = (days: number) =>
    startOfDaysAgoInTimeZone(now, zone, days - 1)

  let from: Date
  let to: Date = now

  switch (input.preset) {
    case '1d':
      from = startOfDaysAgo(1)
      break
    case '7d':
      from = startOfDaysAgo(7)
      break
    case '90d':
      from = startOfDaysAgo(90)
      break
    case 'custom': {
      const fromKey =
        input.fromKey && isDateKey(input.fromKey) ? input.fromKey : null
      const toKey = input.toKey && isDateKey(input.toKey) ? input.toKey : null

      from = fromKey ? startOfLocalDate(fromKey, zone) : startOfDaysAgo(30)
      // Exclusive upper bound: start of the day after the inclusive end key.
      to = toKey ? endOfDayInTimeZone(startOfLocalDate(toKey, zone), zone) : now
      break
    }
    case '30d':
    default:
      from = startOfDaysAgo(30)
      break
  }

  return {
    from,
    to,
    fromISO: from.toISOString(),
    toISO: to.toISOString()
  }
}

/**
 * The last instant still inside a half-open `[from, to)` range. Used when a
 * label should show the inclusive end day rather than the exclusive bound.
 */
export function lastInclusiveInstant(toExclusive: Date): Date {
  return new Date(toExclusive.getTime() - 1)
}
