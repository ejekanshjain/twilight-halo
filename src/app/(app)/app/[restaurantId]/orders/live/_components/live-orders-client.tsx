'use client'

import { useQueryClient } from '@tanstack/react-query'
import { formatDistanceToNow } from 'date-fns'
import {
  AlertCircle,
  CheckCircle2,
  ChefHat,
  Clock,
  Loader2,
  MessageSquare,
  ShoppingBag,
  TableProperties,
  User,
  X
} from 'lucide-react'
import Link from 'next/link'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  getOrdersAction,
  updateOrderStatusAction
} from '~/app/(app)/actions/orders'
import { SortOrderEnum } from '~/components/data-table/enum'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { Card } from '~/components/ui/card'
import { Separator } from '~/components/ui/separator'
import { formatCurrency } from '~/lib/format-currency'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import { useRestaurantContext } from '../../../../components/restaurant-context'

type OrderStatus = 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'

const ACTIVE_STATUSES: OrderStatus[] = ['pending', 'preparing', 'ready']

const URGENCY_THRESHOLD_MS = 10 * 60 * 1000

const statusMeta: Record<
  OrderStatus,
  {
    label: string
    badgeClass: string
    borderClass: string
    sectionClass: string
    Icon: typeof Clock
  }
> = {
  pending: {
    label: 'Pending',
    badgeClass: 'bg-warning/15 text-warning border-warning/20',
    borderClass: 'border-l-warning',
    sectionClass: 'text-warning',
    Icon: Clock
  },
  preparing: {
    label: 'Preparing',
    badgeClass: 'bg-info/15 text-info border-info/20',
    borderClass: 'border-l-info',
    sectionClass: 'text-info',
    Icon: ChefHat
  },
  ready: {
    label: 'Ready',
    badgeClass: 'bg-success/15 text-success border-success/20',
    borderClass: 'border-l-success',
    sectionClass: 'text-success',
    Icon: CheckCircle2
  },
  completed: {
    label: 'Completed',
    badgeClass: 'bg-muted text-muted-foreground border-border',
    borderClass: 'border-l-border',
    sectionClass: 'text-muted-foreground',
    Icon: CheckCircle2
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'bg-destructive/15 text-destructive border-destructive/20',
    borderClass: 'border-l-destructive',
    sectionClass: 'text-destructive',
    Icon: Clock
  }
}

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
      sortBy: 'createdAt' as const,
      sortOrder: SortOrderEnum.ASC,
      filters: { status: ACTIVE_STATUSES }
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

  const handleStatusUpdate = (orderId: string, status: OrderStatus) => {
    setPendingOrderId(orderId)
    updateStatus({ orderId, restaurantId, status })
  }

  const orders = useMemo(() => data?.[0] ?? [], [data])

  const lastUpdated = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      })
    : null

  const grouped = useMemo(() => {
    const result: Record<string, typeof orders> = {
      pending: [],
      preparing: [],
      ready: []
    }
    for (const order of orders) {
      if (order.status in result) {
        result[order.status]!.push(order)
      }
    }
    return result
  }, [orders])

  if (isLoading) {
    return (
      <div className="space-y-8">
        {ACTIVE_STATUSES.map(status => (
          <div key={status} className="space-y-3">
            <div className="bg-muted h-5 w-28 animate-pulse rounded" />
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 2 }).map((_, i) => (
                <div
                  key={i}
                  className="bg-muted h-56 animate-pulse rounded-xl border-l-4 border-l-transparent"
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Live indicator bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="bg-success absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" />
            <span className="bg-success relative inline-flex h-2.5 w-2.5 rounded-full" />
          </span>
          <span className="text-muted-foreground text-sm font-medium">
            {orders.length} active order{orders.length !== 1 ? 's' : ''}
          </span>
        </div>
        {lastUpdated && (
          <span className="text-muted-foreground text-xs">
            Updated {lastUpdated}
          </span>
        )}
      </div>

      {orders.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-24 text-center">
          <ShoppingBag className="text-muted-foreground/40 size-16" />
          <p className="mt-4 text-lg font-semibold">No active orders</p>
          <p className="text-muted-foreground mt-1 text-sm">
            New orders will appear here automatically.
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {ACTIVE_STATUSES.map(status => {
            const statusOrders = grouped[status]
            if (!statusOrders || statusOrders.length === 0) return null
            const meta = statusMeta[status]
            const StatusIcon = meta.Icon

            return (
              <div key={status} className="space-y-3">
                {/* Section header */}
                <div className="flex items-center gap-2">
                  <StatusIcon className={`size-4 ${meta.sectionClass}`} />
                  <h2 className={`text-sm font-semibold ${meta.sectionClass}`}>
                    {meta.label}
                  </h2>
                  <span
                    className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-bold ${meta.badgeClass}`}
                  >
                    {statusOrders.length}
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {statusOrders.map(order => {
                    const orderStatus = order.status as OrderStatus
                    const isUrgent =
                      orderStatus === 'pending' &&
                      Date.now() - new Date(order.createdAt).getTime() >
                        URGENCY_THRESHOLD_MS
                    const itemCount = order.items.reduce(
                      (acc, item) => acc + item.quantity,
                      0
                    )
                    const isUpdating = pendingOrderId === order.id

                    return (
                      <div key={order.id} className="relative">
                        {/* Full-card link sits behind all content */}
                        <Link
                          href={`/app/${restaurantId}/orders/${order.id}`}
                          className="focus-visible:ring-ring absolute inset-0 z-0 rounded-xl focus-visible:ring-2 focus-visible:outline-none"
                          aria-label={`View order #${order.orderNumber}`}
                        />
                        <Card
                          className={`border-l-4 transition-shadow duration-150 hover:shadow-md ${meta.borderClass} h-full gap-0 py-0 ${isUrgent ? 'ring-warning/40 ring-1' : ''}`}
                        >
                          {/* Urgency banner */}
                          {isUrgent && (
                            <div className="text-warning bg-warning/10 flex items-center gap-1.5 rounded-t-[calc(var(--radius)-2px)] px-4 py-1.5 text-xs font-medium">
                              <AlertCircle className="size-3 shrink-0" />
                              Waiting over 10 minutes
                            </div>
                          )}

                          {/* Header */}
                          <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
                            <div className="min-w-0">
                              <div className="font-heading flex items-center gap-2 text-base font-semibold">
                                <span className="font-mono">
                                  #{order.orderNumber}
                                </span>
                                {order.customerNotes && (
                                  <MessageSquare className="text-muted-foreground size-3.5 shrink-0" />
                                )}
                              </div>
                              <div className="text-muted-foreground mt-0.5 flex items-center gap-3 text-xs">
                                {order.table && (
                                  <span className="flex items-center gap-1">
                                    <TableProperties className="size-3" />
                                    {order.table.name}
                                  </span>
                                )}
                                <span
                                  className={`flex items-center gap-1 ${isUrgent ? 'text-warning font-medium' : ''}`}
                                >
                                  <Clock className="size-3" />
                                  {formatDistanceToNow(
                                    new Date(order.createdAt),
                                    { addSuffix: true }
                                  )}
                                </span>
                              </div>
                            </div>
                            <Badge
                              variant="outline"
                              className={`flex shrink-0 items-center gap-1 ${meta.badgeClass}`}
                            >
                              <StatusIcon className="size-3" />
                              {meta.label}
                            </Badge>
                          </div>

                          <Separator />

                          {/* Customer */}
                          <div className="flex items-center gap-2 px-4 py-2.5">
                            <User className="text-muted-foreground size-3.5 shrink-0" />
                            <span className="min-w-0 truncate text-sm font-medium">
                              {order.customerName}
                            </span>
                            {order.customerPhone && (
                              <span className="text-muted-foreground ml-auto shrink-0 text-xs">
                                {order.customerPhone}
                              </span>
                            )}
                          </div>

                          {/* Customer notes */}
                          {order.customerNotes && (
                            <>
                              <Separator />
                              <div className="px-4 py-2">
                                <p className="text-muted-foreground line-clamp-2 text-xs italic">
                                  &ldquo;{order.customerNotes}&rdquo;
                                </p>
                              </div>
                            </>
                          )}

                          <Separator />

                          {/* Items */}
                          <div className="px-4 py-3">
                            <ul className="space-y-1">
                              {order.items.slice(0, 4).map(item => (
                                <li
                                  key={item.id}
                                  className="flex items-center justify-between gap-2 text-sm"
                                >
                                  <span className="min-w-0 truncate">
                                    {item.itemName}
                                  </span>
                                  <span className="text-muted-foreground shrink-0 text-xs font-medium">
                                    ×{item.quantity}
                                  </span>
                                </li>
                              ))}
                              {order.items.length > 4 && (
                                <li className="text-muted-foreground text-xs">
                                  +{order.items.length - 4} more item
                                  {order.items.length - 4 !== 1 ? 's' : ''}
                                </li>
                              )}
                            </ul>
                          </div>

                          <Separator />

                          {/* Footer: total + quick actions (z-10 to sit above the link overlay) */}
                          <div className="relative z-10 flex items-center justify-between gap-2 px-4 py-3">
                            <span className="text-muted-foreground text-xs">
                              {itemCount} item{itemCount !== 1 ? 's' : ''}
                              &nbsp;·&nbsp;
                              <span className="text-foreground font-semibold">
                                {formatCurrency(currencyCode, order.total)}
                              </span>
                            </span>
                            <div className="flex items-center gap-1">
                              {/* Cancel (pending / preparing only) */}
                              {['pending', 'preparing'].includes(
                                orderStatus
                              ) && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive hover:text-destructive hover:bg-destructive/10 h-7 w-7 px-0"
                                  onClick={() =>
                                    handleStatusUpdate(order.id, 'cancelled')
                                  }
                                  disabled={isUpdating}
                                  title="Cancel order"
                                >
                                  <X className="size-3" />
                                </Button>
                              )}

                              {/* Primary action */}
                              {orderStatus === 'pending' && (
                                <Button
                                  size="sm"
                                  className="h-7 gap-1 px-2.5 text-xs"
                                  onClick={() =>
                                    handleStatusUpdate(order.id, 'preparing')
                                  }
                                  disabled={isUpdating}
                                >
                                  {isUpdating ? (
                                    <Loader2 className="size-3 animate-spin" />
                                  ) : (
                                    <>
                                      <ChefHat className="size-3" />
                                      Prepare
                                    </>
                                  )}
                                </Button>
                              )}
                              {orderStatus === 'preparing' && (
                                <Button
                                  size="sm"
                                  className="bg-success hover:bg-success/90 text-success-foreground h-7 gap-1 px-2.5 text-xs"
                                  onClick={() =>
                                    handleStatusUpdate(order.id, 'ready')
                                  }
                                  disabled={isUpdating}
                                >
                                  {isUpdating ? (
                                    <Loader2 className="size-3 animate-spin" />
                                  ) : (
                                    <>
                                      <CheckCircle2 className="size-3" />
                                      Mark Ready
                                    </>
                                  )}
                                </Button>
                              )}
                              {orderStatus === 'ready' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2.5 text-xs"
                                  onClick={() =>
                                    handleStatusUpdate(order.id, 'completed')
                                  }
                                  disabled={isUpdating}
                                >
                                  {isUpdating ? (
                                    <Loader2 className="size-3 animate-spin" />
                                  ) : (
                                    'Complete'
                                  )}
                                </Button>
                              )}
                            </div>
                          </div>
                        </Card>
                      </div>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
