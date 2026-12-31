'use client'

import { useMemo } from 'react'
import { getOrdersAction } from '~/app/(app)/actions/orders'
import { useRestaurantContext } from '~/app/(app)/app/_components/restaurant-context'
import { SortOrderEnum } from '~/components/data-table/enum'
import { formatTime } from '~/lib/format-date'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import {
  LiveOrderBoard,
  useLiveOrderStatusUpdate
} from '../../_components/live-order-board'

export function LiveOrdersClient() {
  const { id: restaurantId, currencyCode, timezone } = useRestaurantContext()
  const queryKey = `live-orders-${restaurantId}`
  const { pendingOrderId, updateStatus, revertStatus } =
    useLiveOrderStatusUpdate(restaurantId, queryKey)

  const params = useMemo(
    () => ({
      restaurantId,
      page: 1,
      limit: 100,
      filters: {
        status: ['pending' as const, 'preparing' as const, 'ready' as const]
      },
      sortBy: 'createdAt' as const,
      sortOrder: SortOrderEnum.ASC
    }),
    [restaurantId]
  )

  const { data, isLoading, dataUpdatedAt } = useSafeActionQuery(
    queryKey,
    getOrdersAction,
    params,
    {
      staleTime: 0,
      refetchInterval: 15_000
    }
  )

  const orders = useMemo(() => data?.[0] ?? [], [data])
  const lastUpdated = dataUpdatedAt
    ? formatTime(dataUpdatedAt, { timeZone: timezone, seconds: true })
    : null

  return (
    <LiveOrderBoard
      orders={orders}
      isLoading={isLoading}
      lastUpdated={lastUpdated}
      restaurantId={restaurantId}
      currencyCode={currencyCode}
      pendingOrderId={pendingOrderId}
      onStatusUpdate={updateStatus}
      onStatusRevert={revertStatus}
    />
  )
}
