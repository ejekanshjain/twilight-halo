'use client'

import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  getOrdersAction,
  updateOrderStatusAction
} from '~/app/(app)/actions/orders'
import { useRestaurantContext } from '~/app/(app)/app/_components/restaurant-context'
import { SortOrderEnum } from '~/components/data-table/enum'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import { LiveOrderBoard } from '../../_components/live-order-board'

export function LiveOrdersClient() {
  const { id: restaurantId, currencyCode } = useRestaurantContext()
  const queryClient = useQueryClient()
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null)

  const queryKey = `live-orders-${restaurantId}`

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
    { refetchInterval: 15_000 }
  )

  const { mutate: updateStatus } = useSafeActionMutation(
    updateOrderStatusAction,
    {
      onSuccess: data => {
        if (data?.success) {
          toast.success('Order status updated')
          queryClient.invalidateQueries({ queryKey: [queryKey] })
          queryClient.invalidateQueries({
            queryKey: [`orders-${restaurantId}`]
          })
        }
        setPendingOrderId(null)
      },
      onError: err => {
        toast.error(err.message || 'Failed to update status')
        setPendingOrderId(null)
      }
    }
  )

  const orders = useMemo(() => data?.[0] ?? [], [data])
  const lastUpdated = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      })
    : null

  return (
    <LiveOrderBoard
      orders={orders}
      isLoading={isLoading}
      lastUpdated={lastUpdated}
      restaurantId={restaurantId}
      currencyCode={currencyCode}
      pendingOrderId={pendingOrderId}
      onStatusUpdate={(orderId, status) => {
        setPendingOrderId(orderId)
        updateStatus({ orderId, restaurantId, status })
      }}
    />
  )
}
