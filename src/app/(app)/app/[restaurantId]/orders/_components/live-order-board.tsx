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
import { useEffect, useRef, useState } from 'react'
import { updateOrderStatusAction } from '~/app/(app)/actions/orders'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '~/components/ui/alert-dialog'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { Card } from '~/components/ui/card'
import { Separator } from '~/components/ui/separator'
import { formatCurrency } from '~/lib/format-currency'
import { useSafeActionMutation } from '~/lib/safe-action-client'
import {
  type SalesOrderSource,
  salesOrderSourceLabel
} from '~/lib/sales-order-source'
import { toastActionError, toastSuccessMessage } from '~/lib/toast-message'

export type LiveOrderStatus =
  'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'

export type LiveOrder = {
  id: string
  orderNumber: string
  customerName: string
  customerPhone: string | null
  customerNotes: string | null
  status: LiveOrderStatus
  source: SalesOrderSource
  currencyCode?: string
  table: { name: string } | null
  items: Array<{
    id: string
    itemName: string
    quantity: number
  }>
  total: string
  createdAt: Date | string
}

const ACTIVE_STATUSES: LiveOrderStatus[] = ['pending', 'preparing', 'ready']
const URGENCY_THRESHOLD_MS = 10 * 60 * 1000

const statusMeta: Record<
  LiveOrderStatus,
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

const ACTIVE_ORDER_STATUSES: LiveOrderStatus[] = [
  'pending',
  'preparing',
  'ready'
]

/**
 * Moves an order to a new status from a live board. The returned promise
 * resolves to true once the board's own query has refetched, so the card
 * already sits in its new section when the board highlights it.
 */
export function useLiveOrderStatusUpdate(
  restaurantId: string,
  boardQueryKey: string
) {
  const queryClient = useQueryClient()
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null)

  const { mutateAsync } = useSafeActionMutation(updateOrderStatusAction, {
    onSuccess: () => {
      toastSuccessMessage('Order status updated')
      const keys = new Set([
        boardQueryKey,
        `orders-${restaurantId}`,
        `live-orders-${restaurantId}`
      ])
      return queryClient.invalidateQueries({
        predicate: query => keys.has(query.queryKey[0] as string)
      })
    },
    onError: err => toastActionError(err, 'Failed to update status'),
    onSettled: () => setPendingOrderId(null)
  })

  const updateStatus = (orderId: string, status: LiveOrderStatus) => {
    setPendingOrderId(orderId)
    return mutateAsync({ orderId, restaurantId, status }).then(
      () => true,
      () => false
    )
  }

  return { pendingOrderId, updateStatus }
}

export function LiveOrderBoard({
  orders,
  isLoading,
  lastUpdated,
  restaurantId,
  currencyCode,
  pendingOrderId,
  statuses = ACTIVE_STATUSES,
  emptyTitle = 'No Active Orders',
  emptyDescription = 'New orders will appear here automatically.',
  onStatusUpdate
}: {
  orders: LiveOrder[]
  isLoading: boolean
  lastUpdated: string | null
  restaurantId: string
  currencyCode: string
  pendingOrderId: string | null
  statuses?: LiveOrderStatus[]
  emptyTitle?: string
  emptyDescription?: string
  onStatusUpdate: (orderId: string, status: LiveOrderStatus) => Promise<boolean>
}) {
  // Cancelling is one click away from Prepare on a busy pass, and it cannot be
  // undone, so it asks first.
  const [cancelTarget, setCancelTarget] = useState<LiveOrder | null>(null)
  // A status change moves the card to another section. The board scrolls to
  // it, focuses it, and pulses its outline so you can find it again.
  const [highlightedOrderId, setHighlightedOrderId] = useState<string | null>(
    null
  )
  const boardRef = useRef<HTMLDivElement>(null)

  const updateStatus = async (orderId: string, status: LiveOrderStatus) => {
    setHighlightedOrderId(null)
    const updated = await onStatusUpdate(orderId, status)
    if (updated && statuses.includes(status)) setHighlightedOrderId(orderId)
  }

  useEffect(() => {
    if (!highlightedOrderId) return
    const link = boardRef.current?.querySelector<HTMLElement>(
      `[data-order-id="${CSS.escape(highlightedOrderId)}"]`
    )
    if (!link) return

    const reduceMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches
    link.scrollIntoView({
      block: 'nearest',
      behavior: reduceMotion ? 'auto' : 'smooth'
    })
    link.focus({ preventScroll: true })
  }, [highlightedOrderId])

  const grouped = statuses.reduce(
    (acc, status) => {
      acc[status] = orders.filter(order => order.status === status)
      return acc
    },
    {} as Record<LiveOrderStatus, LiveOrder[]>
  )

  if (isLoading) {
    return (
      <div className="space-y-8">
        {statuses.map(status => (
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

  const activeOrders = orders.filter(o =>
    ACTIVE_ORDER_STATUSES.includes(o.status)
  )

  return (
    <div ref={boardRef} className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span className="relative flex h-2.5 w-2.5">
            <span className="bg-success absolute inline-flex h-full w-full animate-ping rounded-full opacity-75" />
            <span className="bg-success relative inline-flex h-2.5 w-2.5 rounded-full" />
          </span>
          <span className="text-muted-foreground text-sm font-medium">
            {activeOrders.length} active order
            {activeOrders.length !== 1 ? 's' : ''}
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
          <p className="mt-4 text-lg font-semibold">{emptyTitle}</p>
          <p className="text-muted-foreground mt-1 text-sm">
            {emptyDescription}
          </p>
        </div>
      ) : (
        <div className="space-y-8">
          {statuses.map(status => {
            const statusOrders = grouped[status]
            if (!statusOrders?.length) return null
            const meta = statusMeta[status]
            const StatusIcon = meta.Icon

            return (
              <div key={status} className="space-y-3">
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
                    const isUrgent =
                      order.status === 'pending' &&
                      Date.now() - new Date(order.createdAt).getTime() >
                        URGENCY_THRESHOLD_MS
                    const itemCount = order.items.reduce(
                      (acc, item) => acc + item.quantity,
                      0
                    )
                    const isUpdating = pendingOrderId === order.id
                    const isHighlighted = highlightedOrderId === order.id

                    return (
                      <div key={order.id} className="relative">
                        <Link
                          href={`/app/${restaurantId}/orders/${order.id}`}
                          data-order-id={order.id}
                          className="focus-visible:ring-ring absolute inset-0 z-0 scroll-mt-20 scroll-mb-6 rounded-xl focus-visible:ring-2 focus-visible:outline-none"
                          aria-label={`View order #${order.orderNumber}`}
                        />
                        <Card
                          className={`border-l-4 transition-shadow duration-150 hover:shadow-md ${meta.borderClass} h-full gap-0 py-0 ${isUrgent ? 'ring-warning/40 ring-1' : ''} ${isHighlighted ? 'animate-highlight-outline' : ''}`}
                          onAnimationEnd={event => {
                            if (event.target === event.currentTarget) {
                              setHighlightedOrderId(null)
                            }
                          }}
                        >
                          {isUrgent && (
                            <div className="text-warning bg-warning/10 flex items-center gap-1.5 rounded-t-[calc(var(--radius)-2px)] px-4 py-1.5 text-xs font-medium">
                              <AlertCircle className="size-3 shrink-0" />
                              Waiting over 10 minutes
                            </div>
                          )}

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
                                <span>
                                  {salesOrderSourceLabel(order.source)}
                                </span>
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
                                    x{item.quantity}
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

                          <div className="relative z-10 flex items-center justify-between gap-2 px-4 py-3">
                            <span className="text-muted-foreground text-xs">
                              {itemCount} item{itemCount !== 1 ? 's' : ''}
                              &nbsp;·&nbsp;
                              <span className="text-foreground font-semibold">
                                {formatCurrency(
                                  order.currencyCode || currencyCode,
                                  order.total
                                )}
                              </span>
                            </span>
                            <div className="flex items-center gap-1">
                              {['pending', 'preparing', 'ready'].includes(
                                order.status
                              ) && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  className="text-destructive hover:text-destructive hover:bg-destructive/10 h-7 w-7 px-0"
                                  onClick={() => setCancelTarget(order)}
                                  disabled={isUpdating}
                                  title="Cancel order"
                                >
                                  <X className="size-3" />
                                </Button>
                              )}

                              {order.status === 'pending' && (
                                <Button
                                  size="sm"
                                  className="h-7 gap-1 px-2.5 text-xs"
                                  onClick={() =>
                                    updateStatus(order.id, 'preparing')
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
                              {order.status === 'preparing' && (
                                <Button
                                  size="sm"
                                  className="bg-success hover:bg-success/90 text-success-foreground h-7 gap-1 px-2.5 text-xs"
                                  onClick={() =>
                                    updateStatus(order.id, 'ready')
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
                              {order.status === 'ready' && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2.5 text-xs"
                                  onClick={() =>
                                    updateStatus(order.id, 'completed')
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

      <AlertDialog
        open={cancelTarget !== null}
        onOpenChange={open => {
          if (!open) setCancelTarget(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel Order?</AlertDialogTitle>
            <AlertDialogDescription>
              This cancels order{' '}
              <span className="text-foreground font-medium">
                #{cancelTarget?.orderNumber}
              </span>
              {cancelTarget?.table ? ` on ${cancelTarget.table.name}` : ''}. The
              kitchen stops work on it and it cannot be reopened. A cancelled
              order still counts towards your monthly order limit.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Order</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (cancelTarget) updateStatus(cancelTarget.id, 'cancelled')
                setCancelTarget(null)
              }}
            >
              Yes, Cancel Order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
