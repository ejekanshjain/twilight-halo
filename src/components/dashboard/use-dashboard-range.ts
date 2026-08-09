'use client'

import { createParser, parseAsStringLiteral, useQueryStates } from 'nuqs'
import { useMemo } from 'react'
import {
  PRESET_LABELS,
  QUICK_PRESETS,
  RANGE_PRESETS,
  resolveDashboardRange,
  type RangePreset
} from '~/lib/dashboard-range'
import { dateKeyFromLocalDate, formatDateKey, isDateKey } from '~/lib/timezone'

export { PRESET_LABELS, QUICK_PRESETS, RANGE_PRESETS, type RangePreset }

/**
 * Plain `YYYY-MM-DD` in the URL. Never a Date: `parseAsIsoDate` stores UTC
 * midnight and local getters then shift the day for every viewer outside UTC.
 */
const parseAsDateKey = createParser({
  parse: (value: string) => (isDateKey(value) ? value : null),
  serialize: (value: string) => value
})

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
 * Custom days stay as plain `YYYY-MM-DD` strings in the URL and convert to
 * instants via {@link resolveDashboardRange} / `startOfLocalDate`. Never carry
 * a calendar day in a `Date`.
 *
 * The resolved range is memoised on a per-day key so the derived ISO strings
 * stay stable between renders (preventing query refetch loops).
 */
export function useDashboardRange(timeZone?: string) {
  const [state, setState] = useQueryStates({
    range: parseAsStringLiteral(RANGE_PRESETS).withDefault('30d'),
    from: parseAsDateKey,
    to: parseAsDateKey
  })

  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const todayKey = formatDateKey(new Date(), zone)

  const resolved = useMemo(() => {
    return resolveDashboardRange({
      preset: state.range,
      fromKey: state.from,
      toKey: state.to,
      timeZone: zone
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.range, state.from, state.to, todayKey, zone])

  return {
    preset: state.range,
    /** Inclusive custom start day key, or null when unset. */
    customFrom: state.from,
    /** Inclusive custom end day key, or null when unset. */
    customTo: state.to,
    timeZone: zone,
    ...resolved,
    setPreset: (preset: RangePreset) =>
      setState({ range: preset, from: null, to: null }),
    /**
     * Persist a custom range. `from`/`to` must be naive picker Dates (local
     * Y/M/D only); their calendar day is stored as `YYYY-MM-DD` in the URL.
     */
    setCustom: (from: Date, to: Date) =>
      setState({
        range: 'custom',
        from: dateKeyFromLocalDate(from),
        to: dateKeyFromLocalDate(to)
      })
  }
}
