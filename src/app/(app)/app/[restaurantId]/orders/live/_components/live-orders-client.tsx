'use client'

import { formatDistanceToNow } from 'date-fns'
import {
  ChefHat,
  CheckCircle2,
  Clock,
  ShoppingBag,
  TableProperties,
  User
} from 'lucide-react'
import Link from 'next/link'
import { useMemo } from 'react'
import { getOrdersAction } from '~/app/(app)/actions/orders'
import { SortOrderEnum } from '~/components/data-table/enum'
import { Badge } from '~/components/ui/badge'
import { Card } from '~/components/ui/card'
import { Separator } from '~/components/ui/separator'
import { formatCurrency } from '~/lib/format-currency'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { useRestaurantContext } from '../../../../components/restaurant-context'

type OrderStatus = 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'

const ACTIVE_STATUSES: OrderStatus[] = ['pending', 'preparing', 'ready']

const statusMeta: Record<
  OrderStatus,
  { label: string; badgeClass: string; borderClass: string; Icon: typeof Clock }
> = {
  pending: {
    label: 'Pending',
    badgeClass: 'bg-warning/15 text-warning border-warning/20',
    borderClass: 'border-l-warning',
    Icon: Clock
  },
  preparing: {
    label: 'Preparing',
    badgeClass: 'bg-info/15 text-info border-info/20',
    borderClass: 'border-l-info',
    Icon: ChefHat
  },
  ready: {
    label: 'Ready',
    badgeClass: 'bg-success/15 text-success border-success/20',
    borderClass: 'border-l-success',
    Icon: CheckCircle2
  },
  completed: {
    label: 'Completed',
    badgeClass: 'bg-muted text-muted-foreground border-border',
    borderClass: 'border-l-border',
    Icon: CheckCircle2
  },
  cancelled: {
    label: 'Cancelled',
    badgeClass: 'bg-destructive/15 text-destructive border-destructive/20',
    borderClass: 'border-l-destructive',
    Icon: Clock
  }
}

export function LiveOrdersClient() {
  const { id: restaurantId, currencyCode } = useRestaurantContext()

  const params = useMemo(
    () => ({
      restaurantId,
      page: 1,
      limit: 100,
      sortBy: 'createdAt' as const,
      sortOrder: SortOrderEnum.DESC,
      filters: { status: ACTIVE_STATUSES }
    }),
    [restaurantId]
  )

  const { data, isLoading, dataUpdatedAt } = useSafeActionQuery(
    `live-orders-${restaurantId}`,
    getOrdersAction,
    params,
    { refetchInterval: 15_000 }
  )

  const orders = data?.[0] ?? []

  const lastUpdated = dataUpdatedAt
    ? new Date(dataUpdatedAt).toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      })
    : null

  if (isLoading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="bg-muted h-52 animate-pulse rounded-xl border-l-4 border-l-transparent"
          />
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Live indicator bar */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="bg-success relative flex h-2.5 w-2.5">
            <span className="bg-success absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" />
            <span className="bg-success relative inline-flex h-2.5 w-2.5 rounded-full" />
          </span>
          <span className="text-muted-foreground text-sm font-medium">
            {orders.length} active order{orders.length !== 1 ? 's' : ''}
          </span>
        </div>
        {lastUpdated && (
          <span className="text-muted-foreground text-xs">
            Updated at {lastUpdated}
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
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {orders.map(order => {
            const status = order.status as OrderStatus
            const meta = statusMeta[status] ?? statusMeta.pending
            const StatusIcon = meta.Icon
            const itemCount = order.items.reduce(
              (acc, item) => acc + item.quantity,
              0
            )

            return (
              <Link
                key={order.id}
                href={`/app/${restaurantId}/orders/${order.id}`}
                className="block focus-visible:outline-none"
              >
                <Card
                  className={`hover:shadow-md border-l-4 transition-shadow duration-150 ${meta.borderClass} h-full cursor-pointer gap-0 py-0`}
                >
                  {/* Card header */}
                  <div className="flex items-start justify-between gap-3 px-4 pt-4 pb-3">
                    <div className="min-w-0">
                      <div className="font-heading flex items-center gap-2 text-base font-semibold">
                        <span className="font-mono">#{order.orderNumber}</span>
                      </div>
                      <div className="text-muted-foreground mt-0.5 flex items-center gap-3 text-xs">
                        {order.table && (
                          <span className="flex items-center gap-1">
                            <TableProperties className="size-3" />
                            {order.table.name}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Clock className="size-3" />
                          {formatDistanceToNow(new Date(order.createdAt), {
                            addSuffix: true
                          })}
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

                  <Separator />

                  {/* Items */}
                  <div className="px-4 py-3">
                    <ul className="space-y-1">
                      {order.items.slice(0, 4).map(item => (
                        <li
                          key={item.id}
                          className="flex items-center justify-between gap-2 text-sm"
                        >
                          <span className="min-w-0 truncate text-sm">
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

                  {/* Footer */}
                  <div className="flex items-center justify-between px-4 py-3">
                    <span className="text-muted-foreground text-xs">
                      {itemCount} item{itemCount !== 1 ? 's' : ''}
                    </span>
                    <span className="text-sm font-semibold">
                      {formatCurrency(currencyCode, order.total)}
                    </span>
                  </div>
                </Card>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
