'use client'

import { format, startOfDay, subDays } from 'date-fns'
import { parseAsIsoDate, parseAsStringLiteral, useQueryStates } from 'nuqs'
import { useMemo } from 'react'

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
 * The resolved range is memoised on a per-day key so the derived ISO strings
 * stay stable between renders (preventing query refetch loops).
 */
export function useDashboardRange() {
  const [state, setState] = useQueryStates({
    range: parseAsStringLiteral(RANGE_PRESETS).withDefault('30d'),
    from: parseAsIsoDate,
    to: parseAsIsoDate
  })

  const customFromTime = state.from?.getTime() ?? null
  const customToTime = state.to?.getTime() ?? null
  const todayKey = format(new Date(), 'yyyy-MM-dd')

  const resolved = useMemo(() => {
    const now = new Date()
    let from: Date
    let to: Date = now

    switch (state.range) {
      case '1d':
        from = startOfDay(now)
        break
      case '7d':
        from = subDays(now, 7)
        break
      case '90d':
        from = subDays(now, 90)
        break
      case 'custom':
        from = state.from ?? subDays(now, 30)
        to = state.to ?? now
        break
      case '30d':
      default:
        from = subDays(now, 30)
        break
    }

    return {
      from,
      to,
      fromISO: from.toISOString(),
      toISO: to.toISOString()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.range, customFromTime, customToTime, todayKey])

  return {
    preset: state.range,
    customFrom: state.from,
    customTo: state.to,
    ...resolved,
    setPreset: (preset: RangePreset) =>
      setState({ range: preset, from: null, to: null }),
    setCustom: (from: Date, to: Date) => setState({ range: 'custom', from, to })
  }
}
