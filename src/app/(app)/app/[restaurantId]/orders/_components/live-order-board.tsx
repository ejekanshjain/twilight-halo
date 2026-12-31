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
  Undo2,
  User,
  X
} from 'lucide-react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import {
  revertOrderStatusAction,
  updateOrderStatusAction
} from '~/app/(app)/actions/orders'
import {
  focusArrowItem,
  ShortcutHint,
  useArrowKeys,
  useShortcut,
  useUndoShortcut
} from '~/components/keyboard'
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
import { UNDO_MAX_AGE_MS, UNDO_TOAST_MS } from '~/lib/constants'
import { formatCurrency } from '~/lib/format-currency'
import { isInClosingWindow, isOverlayOpen } from '~/lib/keyboard-events'
import {
  SafeActionError,
  useSafeActionMutation
} from '~/lib/safe-action-client'
import {
  type SalesOrderSource,
  salesOrderSourceLabel
} from '~/lib/sales-order-source'
import {
  ACTIVE_ORDER_STATUSES,
  isRevertibleStatus,
  NEXT_ORDER_STATUS,
  PREVIOUS_ORDER_STATUS,
  type RevertibleOrderStatus,
  SALES_ORDER_STATUS_LABELS
} from '~/lib/sales-order-status'
import {
  dismissToast,
  toastActionError,
  toastErrorMessage,
  toastInfoMessage,
  toastSuccessMessage
} from '~/lib/toast-message'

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
  /** The active invoice that locks the order, if it has one. */
  invoiceOrders: Array<{ invoiceId: string }>
  createdAt: Date | string
}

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
    label: SALES_ORDER_STATUS_LABELS.pending,
    badgeClass: 'bg-warning/15 text-warning border-warning/20',
    borderClass: 'border-l-warning',
    sectionClass: 'text-warning',
    Icon: Clock
  },
  preparing: {
    label: SALES_ORDER_STATUS_LABELS.preparing,
    badgeClass: 'bg-info/15 text-info border-info/20',
    borderClass: 'border-l-info',
    sectionClass: 'text-info',
    Icon: ChefHat
  },
  ready: {
    label: SALES_ORDER_STATUS_LABELS.ready,
    badgeClass: 'bg-success/15 text-success border-success/20',
    borderClass: 'border-l-success',
    sectionClass: 'text-success',
    Icon: CheckCircle2
  },
  completed: {
    label: SALES_ORDER_STATUS_LABELS.completed,
    badgeClass: 'bg-muted text-muted-foreground border-border',
    borderClass: 'border-l-border',
    sectionClass: 'text-muted-foreground',
    Icon: CheckCircle2
  },
  cancelled: {
    label: SALES_ORDER_STATUS_LABELS.cancelled,
    badgeClass: 'bg-destructive/15 text-destructive border-destructive/20',
    borderClass: 'border-l-destructive',
    sectionClass: 'text-destructive',
    Icon: Clock
  }
}

/**
 * How a move ended: `unchanged` when someone else already made it, `refused`
 * by the server, or `failed` when the request did not get through.
 */
type MoveResult = 'moved' | 'unchanged' | 'refused' | 'failed'

/**
 * Moves an order forward or back from a live board. The returned promises
 * resolve once the board's own query has refetched, so the card already sits
 * in its new section when the board highlights it.
 */
export function useLiveOrderStatusUpdate(
  restaurantId: string,
  boardQueryKey: string
) {
  const queryClient = useQueryClient()
  const [pendingOrderId, setPendingOrderId] = useState<string | null>(null)

  const options = {
    onSuccess: (_: unknown, { orderId }: { orderId: string }) => {
      const keys = new Set([
        boardQueryKey,
        `order-${orderId}`,
        `orders-${restaurantId}`,
        `live-orders-${restaurantId}`
      ])
      return queryClient.invalidateQueries({
        predicate: query => keys.has(query.queryKey[0] as string)
      })
    },
    onError: (err: Error) => {
      if (err instanceof SafeActionError) {
        toastActionError(err)
        // The order changed under you, so show where it is now.
        queryClient.invalidateQueries({ queryKey: [boardQueryKey] })
      } else {
        toastErrorMessage(
          'The order did not move. Check your connection and try again.'
        )
      }
    },
    onSettled: () => setPendingOrderId(null)
  }
  const { mutateAsync: update } = useSafeActionMutation(
    updateOrderStatusAction,
    options
  )
  const { mutateAsync: revert } = useSafeActionMutation(
    revertOrderStatusAction,
    options
  )

  const toResult = (err: unknown): MoveResult =>
    err instanceof SafeActionError ? 'refused' : 'failed'

  const updateStatus = (
    orderId: string,
    status: LiveOrderStatus
  ): Promise<MoveResult> => {
    setPendingOrderId(orderId)
    return update({ orderId, restaurantId, status }).then(
      data => (data?.changed ? 'moved' : 'unchanged'),
      toResult
    )
  }

  const revertStatus = (
    orderId: string,
    from: RevertibleOrderStatus
  ): Promise<MoveResult> => {
    setPendingOrderId(orderId)
    return revert({ orderId, restaurantId, from }).then(() => 'moved', toResult)
  }

  return { pendingOrderId, updateStatus, revertStatus }
}

/** Shows a key only on the order card selected from the keyboard. */
const selectedHint =
  'hidden group-has-[[data-order-id]:focus-visible]/order:inline-flex'

const MOVE_TOAST_ID = 'order-move'

/** Replaces the last move's message, so only the latest offers Undo. */
const showMove = (message: string, onUndo?: () => void) =>
  toastSuccessMessage(message, {
    id: MOVE_TOAST_ID,
    action: onUndo && { label: 'Undo', onClick: onUndo },
    duration: onUndo && UNDO_TOAST_MS
  })

/** A forward move this screen made, which Undo can take back. */
type Move = {
  order: LiveOrder
  /** The status the move gave the order. */
  to: RevertibleOrderStatus
  at: number
}

const newMove = (order: LiveOrder, to: RevertibleOrderStatus): Move => ({
  order,
  to,
  at: Date.now()
})

const isRecent = (move: Move) => Date.now() - move.at < UNDO_MAX_AGE_MS

export function LiveOrderBoard({
  orders,
  isLoading,
  lastUpdated,
  restaurantId,
  currencyCode,
  pendingOrderId,
  statuses = ACTIVE_ORDER_STATUSES,
  emptyTitle = 'No Active Orders',
  emptyDescription = 'New orders will appear here automatically.',
  isSessionClosed = false,
  newOrderId = null,
  onStatusUpdate,
  onStatusRevert
}: {
  orders: LiveOrder[]
  isLoading: boolean
  lastUpdated: string | null
  restaurantId: string
  currencyCode: string
  pendingOrderId: string | null
  statuses?: readonly LiveOrderStatus[]
  emptyTitle?: string
  emptyDescription?: string
  /** A closed session's orders are final, so none of them can move back. */
  isSessionClosed?: boolean
  /** An order placed from this screen. The board selects it once it appears. */
  newOrderId?: string | null
  onStatusUpdate: (
    orderId: string,
    status: LiveOrderStatus
  ) => Promise<MoveResult>
  onStatusRevert: (
    orderId: string,
    from: RevertibleOrderStatus
  ) => Promise<MoveResult>
}) {
  // Cancelling is one click away from Prepare on a busy pass, and it cannot be
  // undone, so it asks first.
  const [cancelTarget, setCancelTarget] = useState<LiveOrder | null>(null)
  // A status change moves the card to another section, or off the board. The
  // board scrolls to it, focuses it, and pulses its outline so you can find it
  // again. When it left the board, the card that took its place gets focus.
  const [moved, setMoved] = useState<{
    orderId: string
    index: number
    /** The card selected when you made the move. */
    selected: Element | null
  } | null>(null)
  const boardRef = useRef<HTMLDivElement>(null)
  const undoStack = useRef<Move[]>([])
  const isMounted = useRef(false)

  const cards = () =>
    Array.from(
      boardRef.current?.querySelectorAll<HTMLElement>('[data-arrow-item]') ?? []
    )
  const selectedCard = () =>
    document.activeElement?.closest('[data-arrow-item]') ?? null
  /** What the board needs to find the card again once the order has moved. */
  const locate = (orderId: string) => ({
    orderId,
    index: cards().findIndex(card => card.dataset.orderCard === orderId),
    selected: selectedCard()
  })

  const forgetMoves = (orderId: string, to?: RevertibleOrderStatus) => {
    undoStack.current = undoStack.current.filter(
      move => move.order.id !== orderId || (to !== undefined && move.to !== to)
    )
  }

  const updateStatus = async (order: LiveOrder, status: LiveOrderStatus) => {
    const location = locate(order.id)
    setMoved(null)
    const result = await onStatusUpdate(order.id, status)
    if (result === 'refused' || result === 'failed') return
    setMoved(location)

    const message = `Order #${order.orderNumber} moved to ${statusMeta[status].label}`
    // A cancelled order is final, so its earlier moves go too.
    if (status === 'cancelled') forgetMoves(order.id)
    if (result === 'unchanged' || !isRevertibleStatus(status)) {
      showMove(message)
      return
    }
    undoStack.current.push(newMove(order, status))
    // Undo belongs to this board. Once you left it, the order may be invoiced.
    showMove(
      message,
      isMounted.current ? () => moveBack(order, status) : undefined
    )
  }

  const moveBack = async (order: LiveOrder, from: RevertibleOrderStatus) => {
    const location = locate(order.id)
    const move = undoStack.current.find(
      entry => entry.order.id === order.id && entry.to === from
    )
    forgetMoves(order.id, from)
    setMoved(null)
    const result = await onStatusRevert(order.id, from)
    // The request never arrived, so Undo can try the same move again.
    if (result === 'failed' && move) undoStack.current.push(move)
    if (result !== 'moved') return
    setMoved(location)
    showMove(
      `Order #${order.orderNumber} moved back to ${statusMeta[PREVIOUS_ORDER_STATUS[from]].label}`
    )
  }

  const canMoveBack = (
    status: LiveOrderStatus
  ): status is RevertibleOrderStatus =>
    !isSessionClosed && isRevertibleStatus(status)

  const selectedOrder = () => {
    const { orderId } =
      (document.activeElement as HTMLElement | null)?.dataset ?? {}
    return orderId ? orders.find(order => order.id === orderId) : undefined
  }

  useArrowKeys(boardRef)
  const step = (order: LiveOrder, isBack: boolean) => {
    if (isBack) {
      if (canMoveBack(order.status)) moveBack(order, order.status)
      return
    }
    const next = NEXT_ORDER_STATUS[order.status]
    if (next) updateStatus(order, next)
  }

  useShortcut(' ', event => {
    const order = selectedOrder()
    if (!order) return false
    if (!pendingOrderId) step(order, event.shiftKey)
    return true
  })
  useUndoShortcut(event => {
    undoStack.current = undoStack.current.filter(isRecent)
    const last = undoStack.current.at(-1)
    if (!last) {
      // Ctrl Z and Cmd Z go on to the browser, which may have its own undo.
      if (!event.metaKey && !event.ctrlKey) {
        toastInfoMessage('No recent move to undo', MOVE_TOAST_ID)
      }
      return false
    }
    if (!pendingOrderId) moveBack(last.order, last.to)
    return true
  })
  useShortcut('x', () => {
    const order = selectedOrder()
    if (order && ACTIVE_ORDER_STATUSES.includes(order.status)) {
      setCancelTarget(order)
    }
  })

  useEffect(() => {
    isMounted.current = true
    return () => {
      isMounted.current = false
      dismissToast(MOVE_TOAST_ID)
    }
  }, [])

  /** Whether focus may move to a card: never out of a window or a field. */
  const canSelectCard = () => {
    const focused = document.activeElement
    return (
      !isOverlayOpen() &&
      (!focused ||
        focused === document.body ||
        !!boardRef.current?.contains(focused) ||
        isInClosingWindow(focused) ||
        // The Undo button in the message, which is about to disappear.
        !!focused.closest('[data-sonner-toaster]'))
    )
  }

  useEffect(() => {
    if (!moved || !canSelectCard()) return
    const all = cards()
    const card = all.find(item => item.dataset.orderCard === moved.orderId)
    const focusedCard = selectedCard()
    // You selected another order while this one moved, so leave you there.
    if (focusedCard && focusedCard !== card && focusedCard !== moved.selected) {
      return
    }
    focusArrowItem(card ?? all[Math.min(moved.index, all.length - 1)])
  }, [moved])

  // Someone else moving the selected order rebuilds its card in another
  // section, which drops focus. Select it again where it went, without
  // scrolling: you may be reading another part of the board.
  const selection = useRef<HTMLElement | null>(null)
  useEffect(() => {
    const previous = selection.current
    if (!previous || previous.isConnected) return
    if (document.activeElement !== document.body || isOverlayOpen()) return
    const card = cards().find(
      item => item.dataset.orderCard === previous.dataset.orderCard
    )
    selection.current = null
    if (card) focusArrowItem(card, { scroll: false })
  }, [orders])

  // Select an order placed here, so Space can start on it at once. It gets one
  // chance, when its card first appears, and only if you have not opened a
  // window or selected another order since you placed it.
  const awaited = useRef<{ orderId: string; selected: Element | null } | null>(
    null
  )
  useEffect(() => {
    if (newOrderId) {
      awaited.current = { orderId: newOrderId, selected: selection.current }
    }
  }, [newOrderId])
  useEffect(() => {
    const order = awaited.current
    const card = cards().find(item => item.dataset.orderCard === order?.orderId)
    if (!order || !card) return
    awaited.current = null
    const focusedCard = selectedCard()
    if (!canSelectCard()) return
    if (focusedCard && focusedCard !== order.selected) return
    focusArrowItem(card)
  }, [newOrderId, orders])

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
    <div
      ref={boardRef}
      className="space-y-6"
      onBlur={() => {
        // Forget the card once you click away from it. Wait a moment, because
        // a card that moves section also loses focus as it is replaced.
        const card = selection.current
        setTimeout(() => {
          const isLeft =
            card?.isConnected && document.activeElement === document.body
          if (isLeft && selection.current === card) selection.current = null
        })
      }}
      onFocus={event => {
        selection.current =
          event.target.closest<HTMLElement>('[data-arrow-item]')
      }}
    >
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
                    const isHighlighted = moved?.orderId === order.id

                    return (
                      <div
                        key={order.id}
                        data-arrow-item
                        data-order-card={order.id}
                        className="group/order relative scroll-mt-20 scroll-mb-6"
                      >
                        <Link
                          href={`/app/${restaurantId}/orders/${order.id}`}
                          // Lets a closing window find the card after it moved.
                          id={`order-card-${order.id}`}
                          data-order-id={order.id}
                          className="focus-visible:ring-ring absolute inset-0 z-0 rounded-xl focus-visible:ring-3 focus-visible:outline-none"
                          aria-label={`View order #${order.orderNumber}${order.table ? `, ${order.table.name}` : ''}, ${meta.label}`}
                        />
                        <Card
                          className={`border-l-4 transition-shadow duration-150 hover:shadow-md ${meta.borderClass} h-full gap-0 py-0 ${isUrgent ? 'ring-warning/40 ring-1' : ''} ${isHighlighted ? 'animate-highlight-outline' : ''}`}
                          onAnimationEnd={event => {
                            if (event.target === event.currentTarget) {
                              setMoved(null)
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
                              {canMoveBack(order.status) &&
                                !order.invoiceOrders.length && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 w-7 px-0"
                                    onClick={() => {
                                      if (canMoveBack(order.status)) {
                                        moveBack(order, order.status)
                                      }
                                    }}
                                    disabled={isUpdating}
                                    aria-label={`Move back to ${statusMeta[PREVIOUS_ORDER_STATUS[order.status]].label}`}
                                    title={`Move back to ${statusMeta[PREVIOUS_ORDER_STATUS[order.status]].label}`}
                                  >
                                    <Undo2 className="size-3" />
                                  </Button>
                                )}
                              {ACTIVE_ORDER_STATUSES.includes(order.status) && (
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
                                    updateStatus(order, 'preparing')
                                  }
                                  disabled={isUpdating}
                                >
                                  {isUpdating ? (
                                    <Loader2 className="size-3 animate-spin" />
                                  ) : (
                                    <>
                                      <ChefHat className="size-3" />
                                      Prepare
                                      <ShortcutHint
                                        keys={['Space']}
                                        className={selectedHint}
                                      />
                                    </>
                                  )}
                                </Button>
                              )}
                              {order.status === 'preparing' && (
                                <Button
                                  size="sm"
                                  className="bg-success hover:bg-success/90 text-success-foreground h-7 gap-1 px-2.5 text-xs"
                                  onClick={() => updateStatus(order, 'ready')}
                                  disabled={isUpdating}
                                >
                                  {isUpdating ? (
                                    <Loader2 className="size-3 animate-spin" />
                                  ) : (
                                    <>
                                      <CheckCircle2 className="size-3" />
                                      Mark Ready
                                      <ShortcutHint
                                        keys={['Space']}
                                        className={selectedHint}
                                      />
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
                                    updateStatus(order, 'completed')
                                  }
                                  disabled={isUpdating}
                                >
                                  {isUpdating ? (
                                    <Loader2 className="size-3 animate-spin" />
                                  ) : (
                                    <>
                                      Complete
                                      <ShortcutHint
                                        keys={['Space']}
                                        className={selectedHint}
                                      />
                                    </>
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
                if (cancelTarget) updateStatus(cancelTarget, 'cancelled')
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
