'use client'

import { createParser, parseAsStringLiteral, useQueryStates } from 'nuqs'
import { useEffect, useMemo, useState } from 'react'
import {
  PRESET_LABELS,
  QUICK_PRESETS,
  RANGE_PRESETS,
  resolveDashboardRange,
  type RangePreset
} from '~/lib/dashboard-range'
import {
  dateKeyFromLocalDate,
  endOfDayInTimeZone,
  formatDateKey,
  isDateKey
} from '~/lib/timezone'

export { PRESET_LABELS, QUICK_PRESETS, RANGE_PRESETS, type RangePreset }

const rangeRefreshCallbacks = new Set<() => void>()
let removeRangeRefreshListeners: (() => void) | undefined

/** Share one focus/visibility subscription across the picker and dashboard. */
function subscribeToRangeRefresh(callback: () => void) {
  rangeRefreshCallbacks.add(callback)

  if (!removeRangeRefreshListeners) {
    const refreshRanges = () => {
      for (const refresh of rangeRefreshCallbacks) refresh()
    }
    const refreshVisibleRanges = () => {
      if (document.visibilityState === 'visible') refreshRanges()
    }

    window.addEventListener('focus', refreshRanges)
    document.addEventListener('visibilitychange', refreshVisibleRanges)
    removeRangeRefreshListeners = () => {
      window.removeEventListener('focus', refreshRanges)
      document.removeEventListener('visibilitychange', refreshVisibleRanges)
    }
  }

  return () => {
    rangeRefreshCallbacks.delete(callback)
    if (rangeRefreshCallbacks.size === 0) {
      removeRangeRefreshListeners?.()
      removeRangeRefreshListeners = undefined
    }
  }
}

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
 * Preset ranges refresh when the window regains focus and when the restaurant's
 * local day changes. The derived ISO strings otherwise stay stable, preventing
 * query refetch loops while ensuring a refetch includes recent activity.
 */
export function useDashboardRange(timeZone?: string) {
  const [state, setState] = useQueryStates({
    range: parseAsStringLiteral(RANGE_PRESETS).withDefault('30d'),
    from: parseAsDateKey,
    to: parseAsDateKey
  })

  const zone = timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone
  const [now, setNow] = useState(() => new Date())
  const todayKey = formatDateKey(now, zone)

  useEffect(() => {
    const refreshRange = () => setNow(new Date())
    const delayUntilTomorrow = Math.max(
      endOfDayInTimeZone(new Date(), zone).getTime() - Date.now() + 1,
      1
    )
    const timer = window.setTimeout(refreshRange, delayUntilTomorrow)
    const unsubscribe = subscribeToRangeRefresh(refreshRange)

    return () => {
      window.clearTimeout(timer)
      unsubscribe()
    }
  }, [todayKey, zone])

  const resolved = useMemo(() => {
    return resolveDashboardRange({
      preset: state.range,
      fromKey: state.from,
      toKey: state.to,
      timeZone: zone,
      now
    })
  }, [state.range, state.from, state.to, now, zone])

  return {
    preset: state.range,
    /** Inclusive custom start day key, or null when unset. */
    customFrom: state.from,
    /** Inclusive custom end day key, or null when unset. */
    customTo: state.to,
    todayKey,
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
