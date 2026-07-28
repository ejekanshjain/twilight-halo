'use client'

import { parseAsIsoDate, parseAsStringLiteral, useQueryStates } from 'nuqs'
import { useMemo } from 'react'
import {
  calendarDateInTimeZone,
  endOfDayInTimeZone,
  formatDateKey,
  startOfDaysAgoInTimeZone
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

/**
 * Reads the active dashboard date range from the URL (via nuqs) and resolves it
 * to concrete `from`/`to` dates. Shared by the range picker and the dashboards
 * so they stay in sync and persist across reloads.
 *
 * `timeZone` is the zone the range is expressed in: pass the restaurant's, so
 * "Today" means the restaurant's today and a custom range covers its calendar
 * days, whatever zone the browser happens to be in. Leave it unset on platform
 * dashboards, which have no single local zone.
 *
 * The resolved range is memoised on a per-day key so the derived ISO strings
 * stay stable between renders (preventing query refetch loops).
 */
export function useDashboardRange(timeZone?: string) {
  const [state, setState] = useQueryStates({
    range: parseAsStringLiteral(RANGE_PRESETS).withDefault('30d'),
    from: parseAsIsoDate,
    to: parseAsIsoDate
  })

  const customFromTime = state.from?.getTime() ?? null
  const customToTime = state.to?.getTime() ?? null
  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const todayKey = formatDateKey(new Date(), zone)

  const resolved = useMemo(() => {
    const now = new Date()

    /**
     * Midnight of the local day `days` calendar days back, counting today as
     * the first. "Last 7 days" is therefore today plus the six before it, all
     * whole local days, so every bucket on the chart is a complete day of
     * trading rather than a window cut at whatever time it happens to be.
     */
    const startOfDaysAgo = (days: number) =>
      startOfDaysAgoInTimeZone(now, zone, days - 1)

    let from: Date
    let to: Date = now

    switch (state.range) {
      case '1d':
        from = startOfDaysAgo(1)
        break
      case '7d':
        from = startOfDaysAgo(7)
        break
      case '90d':
        from = startOfDaysAgo(90)
        break
      case 'custom':
        // The calendar hands back naive local days. Read them as the
        // restaurant's days, and make the end bound the following local
        // midnight so the last day is included in full.
        from = state.from
          ? calendarDateInTimeZone(state.from, zone)
          : startOfDaysAgo(30)
        to = state.to
          ? endOfDayInTimeZone(calendarDateInTimeZone(state.to, zone), zone)
          : now
        break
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.range, customFromTime, customToTime, todayKey, zone])

  return {
    preset: state.range,
    customFrom: state.from,
    customTo: state.to,
    timeZone: zone,
    ...resolved,
    setPreset: (preset: RangePreset) =>
      setState({ range: preset, from: null, to: null }),
    setCustom: (from: Date, to: Date) => setState({ range: 'custom', from, to })
  }
}
