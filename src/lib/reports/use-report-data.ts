'use client'

import { getReportAction } from '~/app/(app)/actions/report'
import { useRestaurantContext } from '~/app/(app)/app/_components/restaurant-context'
import { useDashboardRange } from '~/components/dashboard/use-dashboard-range'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import type { ReportData } from './types'

/**
 * Fetch a report's data for the current restaurant + date range.
 *
 * Every report page uses the exact same hook: it reads the restaurant context,
 * the dashboard date-range URL state, and calls the shared `getReportAction`
 * with the report's slug, returning the shared `ReportData` shape plus the
 * resolved ISO range (for the CSV file name).
 */
export function useReportData(slug: string) {
  const { id: restaurantId, timezone } = useRestaurantContext()
  const { fromISO, toISO } = useDashboardRange(timezone)

  const query = useSafeActionQuery(
    `report-${slug}-${restaurantId}`,
    getReportAction,
    { slug, restaurantId, from: fromISO, to: toISO },
    { placeholderData: prev => prev }
  )

  return {
    ...query,
    data: query.data as ReportData | undefined,
    restaurantId,
    timezone,
    fromISO,
    toISO
  }
}
