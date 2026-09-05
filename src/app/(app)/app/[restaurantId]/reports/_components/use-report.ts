'use client'

import { useDashboardRange } from '~/components/dashboard/use-dashboard-range'
import { lastInclusiveInstant } from '~/lib/dashboard-range'
import { useSafeActionQuery, type AnyAction } from '~/lib/safe-action-client'
import { formatDateKey } from '~/lib/timezone'
import { useRestaurantContext } from '../../../_components/restaurant-context'

/**
 * Load one report for the restaurant and the date range in the URL.
 *
 * Wraps `useSafeActionQuery` with the range from `useDashboardRange`, so every
 * report and the shared picker agree on the same restaurant-local days, and
 * derives the three display states the report components render:
 * skeletons on first load, a full-page error with no data, and a banner over
 * stale data when a refetch fails.
 */
export function useReport<TAction extends AnyAction>(
  name: string,
  action: TAction
) {
  const { id: restaurantId, currencyCode, timezone } = useRestaurantContext()
  const { from, to, fromISO, toISO } = useDashboardRange(timezone)

  const query = useSafeActionQuery(
    `report-${name}-${restaurantId}`,
    action,
    { restaurantId, from: fromISO, to: toISO },
    { staleTime: 60_000, placeholderData: prev => prev }
  )

  const hasData = query.data != null
  const fromKey = formatDateKey(from, timezone)
  const toKey = formatDateKey(lastInclusiveInstant(to), timezone)

  return {
    data: query.data,
    refetch: query.refetch,
    isFetching: query.isFetching,
    // Never paint zeros from a failed query: that reads as a dead trading day.
    loading: query.isLoading || (!hasData && query.isFetching),
    showHardError: query.isError && !hasData && !query.isFetching,
    showSoftError: query.isError && hasData,
    currencyCode,
    timezone,
    /** File name for a CSV export of this report and range. */
    exportFileName: `${name}-${fromKey}-to-${toKey}.csv`
  }
}
