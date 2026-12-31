'use client'

import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeft,
  Check,
  Edit2,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBag,
  Star,
  Trash2,
  Undo2,
  X
} from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { getOrderableChargesAction } from '~/app/(app)/actions/charges'
import {
  getOrderByIdAction,
  revertOrderStatusAction,
  updateOrderItemsAction,
  updateOrderStatusAction
} from '~/app/(app)/actions/orders'
import { useRestaurantContext } from '~/app/(app)/app/_components/restaurant-context'
import {
  ShortcutHint,
  useAriaShortcut,
  useShortcut
} from '~/components/keyboard'
import { PageHeading } from '~/components/page-heading'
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
import { Card, CardContent, CardHeader, CardTitle } from '~/components/ui/card'
import { Separator } from '~/components/ui/separator'
import { chargeLabel } from '~/lib/charges-domain'
import { MAX_ORDER_ITEM_QUANTITY } from '~/lib/constants'
import { formatCurrency } from '~/lib/format-currency'
import { formatDateTime } from '~/lib/format-date'
import { money } from '~/lib/money'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import { salesOrderSourceLabel } from '~/lib/sales-order-source'
import {
  ACTIVE_ORDER_STATUSES,
  isRevertibleStatus,
  PREVIOUS_ORDER_STATUS,
  SALES_ORDER_STATUS_LABELS,
  type SalesOrderStatus
} from '~/lib/sales-order-status'
import {
  toastActionError,
  toastErrorMessage,
  toastSuccessMessage
} from '~/lib/toast-message'
import {
  ChargePicker,
  type ChargeOption
} from '../../_components/charge-picker'

interface OrderDetailClientProps {
  restaurantId: string
  orderId: string
}

const statusColor = (status: string) => {
  switch (status) {
    case 'pending':
      return 'bg-warning/15 text-warning border-warning/20'
    case 'preparing':
      return 'bg-info/15 text-info border-info/20'
    case 'ready':
      return 'bg-success/15 text-success border-success/20'
    case 'completed':
      return 'bg-muted text-muted-foreground border-border'
    case 'cancelled':
      return 'bg-destructive/15 text-destructive border-destructive/20'
    default:
      return ''
  }
}

export function OrderDetailClient({
  restaurantId,
  orderId
}: OrderDetailClientProps) {
  const { currencyCode: restaurantCurrencyCode, timezone } =
    useRestaurantContext()
  const queryClient = useQueryClient()

  const [isEditing, setIsEditing] = useState(false)
  // Cancelling cannot be undone, so it asks first. Same rule as the live board.
  const [cancelOpen, setCancelOpen] = useState(false)
  const [editQuantities, setEditQuantities] = useState<Record<string, number>>(
    {}
  )
  const [editChargeIds, setEditChargeIds] = useState<string[]>([])

  const queryKey = `order-${orderId}`

  const { data: order, isLoading } = useSafeActionQuery(
    queryKey,
    getOrderByIdAction,
    { orderId, restaurantId }
  )

  const currencyCode = order?.currencyCode || restaurantCurrencyCode

  const { data: orderableCharges } = useSafeActionQuery(
    `orderable-charges-${restaurantId}`,
    getOrderableChargesAction,
    { restaurantId },
    { enabled: isEditing, staleTime: 60_000 }
  )

  const showStatus = (direction: string, status: SalesOrderStatus) =>
    toastSuccessMessage(
      `Order #${order?.orderNumber} moved ${direction} ${SALES_ORDER_STATUS_LABELS[status]}`
    )
  const statusOptions = {
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: [queryKey] })
      queryClient.invalidateQueries({ queryKey: [`orders-${restaurantId}`] })
    },
    onError: (err: Error) => toastActionError(err, 'Failed to update status')
  }
  const { mutate: updateStatus, isPending: isMovingForward } =
    useSafeActionMutation(updateOrderStatusAction, {
      ...statusOptions,
      onSuccess: (_, { status }) => showStatus('to', status)
    })
  const { mutate: revertStatus, isPending: isMovingBack } =
    useSafeActionMutation(revertOrderStatusAction, {
      ...statusOptions,
      onSuccess: (_, { from }) =>
        showStatus('back to', PREVIOUS_ORDER_STATUS[from])
    })
  const isUpdatingStatus = isMovingForward || isMovingBack

  const { mutate: updateItems, isPending: isUpdatingItems } =
    useSafeActionMutation(updateOrderItemsAction, {
      onSuccess: data => {
        if (data?.success) {
          toastSuccessMessage('Order updated successfully')
          setIsEditing(false)
          setEditQuantities({})
          queryClient.invalidateQueries({ queryKey: [queryKey] })
          queryClient.invalidateQueries({
            queryKey: [`orders-${restaurantId}`]
          })
        }
      },
      onError: err => toastActionError(err, 'Failed to update order')
    })

  const startEditing = () => {
    if (!order) return
    const initial: Record<string, number> = {}
    order.items.forEach((item: any) => {
      initial[item.id] = item.quantity
    })
    setEditQuantities(initial)
    setEditChargeIds(order.charges.map(charge => charge.chargeId ?? charge.id))
    setIsEditing(true)
  }

  const cancelEditing = () => {
    setIsEditing(false)
    setEditQuantities({})
  }

  const handleSaveItems = () => {
    if (!order) return

    const allRemoved = Object.values(editQuantities).every(q => q === 0)
    if (allRemoved) {
      toastErrorMessage('At least one item must remain in the order')
      return
    }

    const itemUpdates = Object.entries(editQuantities).map(
      ([id, quantity]) => ({
        id,
        quantity
      })
    )

    updateItems({
      orderId: order.id,
      restaurantId,
      items: itemUpdates,
      chargeIds: editChargeIds
    })
  }

  const handleStatusUpdate = (status: SalesOrderStatus) => {
    if (!order) return
    updateStatus({ orderId: order.id, restaurantId, status })
  }

  // Undo stops once the order is on an invoice or its table session closed.
  const revertFrom =
    order &&
    isRevertibleStatus(order.status) &&
    !order.activeInvoice &&
    !order.session.endedAt
      ? order.status
      : null

  const moveBack = () => {
    if (!revertFrom || isUpdatingStatus) return
    revertStatus({ orderId, restaurantId, from: revertFrom })
  }

  const ariaShortcut = useAriaShortcut()
  // Off while editing, when Z would sound like undoing a quantity. Ctrl Z and
  // Cmd Z stay with the boards, which know the moves you made.
  const canPressUndo = revertFrom !== null && !isEditing
  useShortcut('z', moveBack, canPressUndo)

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="text-muted-foreground h-6 w-6 animate-spin" />
      </div>
    )
  }

  if (!order) {
    return (
      <div className="py-24 text-center">
        <p className="text-muted-foreground">Order not found.</p>
        <Button variant="outline" size="sm" className="mt-4" asChild>
          <Link href={`/app/${restaurantId}/orders`}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Orders
          </Link>
        </Button>
      </div>
    )
  }

  const items = order.items || []

  // The order's own charges come first, so one whose registry entry was
  // turned off or deleted can still be kept; active registry charges follow.
  const chargeOptions: ChargeOption[] = [
    ...order.charges.map(charge => ({
      id: charge.chargeId ?? charge.id,
      name: charge.name,
      type: charge.type,
      value: charge.value
    })),
    ...(orderableCharges ?? []).filter(
      charge => !order.charges.some(applied => applied.chargeId === charge.id)
    )
  ]

  // Per-rate tax from the line snapshots. Under the `invoice` rounding policy
  // the header is rounded once per rate, so these rows can differ from it by
  // a minor unit; the invoice is the authoritative document.
  const taxRows = (() => {
    const rows = new Map<
      string,
      { name: string; rate: string; amount: ReturnType<typeof money> }
    >()
    for (const item of [...items, ...order.charges]) {
      for (const rate of item.taxRates ?? []) {
        const rateLabel = money(rate.rate).toString()
        const key = `${rate.name}|${rateLabel}`
        const row = rows.get(key) ?? {
          name: rate.name,
          rate: rateLabel,
          amount: money(0)
        }
        row.amount = row.amount.add(money(rate.amount))
        rows.set(key, row)
      }
    }
    return Array.from(rows.values()).map(row => ({
      ...row,
      amount: row.amount.toString()
    }))
  })()
  const isTerminal =
    ['completed', 'cancelled'].includes(order.status) || !!order.activeInvoice
  const allRemoved =
    isEditing && Object.values(editQuantities).every(q => q === 0)

  return (
    <div className="space-y-6">
      {/* Back link */}
      <Button variant="ghost" size="sm" className="-ml-2" asChild>
        <Link href={`/app/${restaurantId}/orders`}>
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Orders
        </Link>
      </Button>

      {/* Page heading */}
      <PageHeading
        title={`Order #${order.orderNumber}`}
        description={`Placed on ${formatDateTime(order.createdAt, { timeZone: timezone })}`}
        icon={ShoppingBag}
      >
        <div className="flex items-center gap-2">
          <Badge
            variant="outline"
            className={`font-medium ${statusColor(order.status)}`}
          >
            {order.status.toUpperCase()}
          </Badge>
          <Badge variant="outline">{salesOrderSourceLabel(order.source)}</Badge>
          {order.table && (
            <Badge variant="outline" className="font-mono">
              {order.table.name}
            </Badge>
          )}
          {order.activeInvoice && (
            <Badge variant="outline" asChild>
              <Link
                href={`/app/${restaurantId}/invoices/${order.activeInvoice.id}`}
              >
                Invoice {order.activeInvoice.invoiceNumber}
              </Link>
            </Badge>
          )}
        </div>
      </PageHeading>

      {order.activeInvoice && (
        <div className="border-info/25 bg-info/10 text-info rounded-lg border px-3 py-2 text-sm">
          This order is on an active invoice and cannot be edited or cancelled.
          Void the invoice first if you need to correct it.
        </div>
      )}

      {/* Status action bar */}
      {(!isTerminal || revertFrom) && (
        <div className="bg-muted/20 rounded-lg border px-4 py-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-muted-foreground text-sm font-medium">
              Update Status:
            </span>
            {order.status === 'pending' && (
              <Button
                size="sm"
                onClick={() => handleStatusUpdate('preparing')}
                disabled={isUpdatingStatus}
              >
                {isUpdatingStatus && (
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                )}
                Start Preparing
              </Button>
            )}
            {order.status === 'preparing' && (
              <Button
                size="sm"
                className="bg-success hover:bg-success/90 text-success-foreground"
                onClick={() => handleStatusUpdate('ready')}
                disabled={isUpdatingStatus}
              >
                {isUpdatingStatus && (
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                )}
                Mark Ready
              </Button>
            )}
            {order.status === 'ready' && (
              <Button
                size="sm"
                onClick={() => handleStatusUpdate('completed')}
                disabled={isUpdatingStatus}
              >
                {isUpdatingStatus && (
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                )}
                Complete Order
              </Button>
            )}
            {revertFrom && (
              <Button
                size="sm"
                variant="outline"
                onClick={moveBack}
                aria-keyshortcuts={canPressUndo ? ariaShortcut('Z') : undefined}
                disabled={isUpdatingStatus}
              >
                <Undo2 className="mr-1 h-4 w-4" />
                Move Back to{' '}
                {SALES_ORDER_STATUS_LABELS[PREVIOUS_ORDER_STATUS[revertFrom]]}
                {canPressUndo ? <ShortcutHint keys={['Z']} /> : null}
              </Button>
            )}
            {ACTIVE_ORDER_STATUSES.includes(order.status) && (
              <>
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => setCancelOpen(true)}
                  disabled={isUpdatingStatus}
                >
                  Cancel Order
                </Button>
                <AlertDialog open={cancelOpen} onOpenChange={setCancelOpen}>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Cancel Order?</AlertDialogTitle>
                      <AlertDialogDescription>
                        This cancels order{' '}
                        <span className="text-foreground font-medium">
                          #{order.orderNumber}
                        </span>
                        . The kitchen stops work on it and it cannot be
                        reopened. A cancelled order still counts towards your
                        monthly order limit.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Keep Order</AlertDialogCancel>
                      <AlertDialogAction
                        variant="destructive"
                        onClick={() => {
                          setCancelOpen(false)
                          handleStatusUpdate('cancelled')
                        }}
                      >
                        Yes, Cancel Order
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </>
            )}
          </div>
        </div>
      )}

      {/* Main content */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Left: Customer + Items */}
        <div className="space-y-6 lg:col-span-2">
          {/* Customer details */}
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                Customer Details
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium">{order.customerName}</p>
              {order.customerPhone && (
                <p className="text-muted-foreground">{order.customerPhone}</p>
              )}
              {order.customerEmail && (
                <p className="text-muted-foreground">{order.customerEmail}</p>
              )}
              {order.customerNotes && (
                <>
                  <Separator className="my-2" />
                  <p className="text-muted-foreground text-xs italic">
                    &ldquo;{order.customerNotes}&rdquo;
                  </p>
                </>
              )}
            </CardContent>
          </Card>

          {/* Order items */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                Order Items ({items.length})
              </CardTitle>
              {!isTerminal && !isEditing && (
                <Button size="sm" variant="outline" onClick={startEditing}>
                  <Edit2 className="mr-2 h-4 w-4" />
                  Edit Items
                </Button>
              )}
              {isEditing && (
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={cancelEditing}
                    disabled={isUpdatingItems}
                  >
                    <X className="mr-2 h-4 w-4" />
                    Cancel
                  </Button>
                  <Button
                    size="sm"
                    onClick={handleSaveItems}
                    disabled={isUpdatingItems || allRemoved}
                  >
                    {isUpdatingItems ? (
                      <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="mr-2 h-4 w-4" />
                    )}
                    Save Changes
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent className="space-y-5">
              {items.map((item: any) => {
                const qty = isEditing
                  ? (editQuantities[item.id] ?? item.quantity)
                  : item.quantity
                const isRemoved = isEditing && qty === 0

                return (
                  <div
                    key={item.id}
                    className={`space-y-1.5 transition-opacity ${isRemoved ? 'opacity-40' : ''}`}
                  >
                    <div className="flex items-center gap-3">
                      {/* Quantity stepper (edit mode) */}
                      {isEditing && (
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-7 w-7"
                            aria-label={
                              qty <= 1
                                ? `Remove ${item.itemName}`
                                : `Decrease quantity of ${item.itemName}`
                            }
                            onClick={() =>
                              setEditQuantities(prev => ({
                                ...prev,
                                [item.id]: Math.max(0, qty - 1)
                              }))
                            }
                          >
                            {qty <= 1 ? (
                              <Trash2
                                className="text-destructive h-3 w-3"
                                aria-hidden
                              />
                            ) : (
                              <Minus className="h-3 w-3" aria-hidden />
                            )}
                          </Button>
                          <span
                            className="w-6 text-center font-mono text-sm"
                            aria-live="polite"
                            aria-atomic="true"
                          >
                            {qty}
                          </span>
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-7 w-7"
                            aria-label={`Increase quantity of ${item.itemName}`}
                            onClick={() =>
                              setEditQuantities(prev => ({
                                ...prev,
                                [item.id]: Math.min(
                                  MAX_ORDER_ITEM_QUANTITY,
                                  qty + 1
                                )
                              }))
                            }
                            disabled={
                              isRemoved || qty >= MAX_ORDER_ITEM_QUANTITY
                            }
                          >
                            <Plus className="h-3 w-3" aria-hidden />
                          </Button>
                        </div>
                      )}

                      {/* Item name */}
                      <div className="flex-1 text-sm">
                        {!isEditing && (
                          <span className="text-muted-foreground mr-1.5">
                            {item.quantity}x
                          </span>
                        )}
                        <span className="font-medium italic">
                          {item.itemName}
                        </span>
                      </div>

                      {/* Price */}
                      <span className="text-sm font-medium">
                        {formatCurrency(currencyCode, item.total)}
                      </span>

                      {/* Remove / restore button (edit mode) */}
                      {isEditing && !isRemoved && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="text-destructive hover:text-destructive hover:bg-destructive/10 h-7 w-7 shrink-0"
                          aria-label={`Remove ${item.itemName}`}
                          onClick={() =>
                            setEditQuantities(prev => ({
                              ...prev,
                              [item.id]: 0
                            }))
                          }
                        >
                          <Trash2 className="h-3 w-3" aria-hidden />
                        </Button>
                      )}
                      {isEditing && isRemoved && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7 shrink-0"
                          aria-label={`Restore ${item.itemName}`}
                          onClick={() =>
                            setEditQuantities(prev => ({
                              ...prev,
                              [item.id]: item.quantity
                            }))
                          }
                        >
                          <RotateCcw className="h-3 w-3" aria-hidden />
                        </Button>
                      )}
                    </div>

                    {/* Add-ons */}
                    {item.addOns && item.addOns.length > 0 && (
                      <div
                        className={`space-y-0.5 pl-${isEditing ? '20' : '6'} text-muted-foreground text-xs`}
                      >
                        {item.addOns.map((addon: any) => (
                          <div key={addon.id} className="flex justify-between">
                            <span>+ {addon.addOnName}</span>
                            <span>
                              {formatCurrency(currencyCode, addon.unitPrice)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                    {isRemoved && (
                      <p className="text-destructive pl-20 text-xs">
                        Will be removed on save
                      </p>
                    )}
                  </div>
                )
              })}

              {allRemoved && (
                <p className="text-destructive py-2 text-center text-sm">
                  At least one item must remain in the order
                </p>
              )}

              {isEditing && (
                <>
                  <Separator />
                  <ChargePicker
                    options={chargeOptions}
                    selected={editChargeIds}
                    onChange={setEditChargeIds}
                    currencyCode={currencyCode}
                    disabled={isUpdatingItems}
                  />
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Right: Order summary */}
        <div>
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                Order Summary
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="text-muted-foreground flex justify-between">
                <span>Source</span>
                <span>{salesOrderSourceLabel(order.source)}</span>
              </div>
              <div className="text-muted-foreground flex justify-between">
                <span>Subtotal</span>
                <span>{formatCurrency(currencyCode, order.itemSubtotal)}</span>
              </div>
              {order.charges.map(charge => (
                <div
                  key={charge.id}
                  className="text-muted-foreground flex justify-between"
                >
                  <span>{chargeLabel(charge)}</span>
                  <span>{formatCurrency(currencyCode, charge.subtotal)}</span>
                </div>
              ))}
              {money(order.totalTax).gt(0) && (
                <div className="text-muted-foreground flex justify-between">
                  <span>Tax</span>
                  <span>{formatCurrency(currencyCode, order.totalTax)}</span>
                </div>
              )}
              {taxRows.map(row => (
                <div
                  key={`${row.name}-${row.rate}`}
                  className="text-muted-foreground flex justify-between text-xs"
                >
                  <span>
                    {row.name} {row.rate}%
                  </span>
                  <span>{formatCurrency(currencyCode, row.amount)}</span>
                </div>
              ))}
              {order.taxRounding === 'invoice' && taxRows.length > 0 && (
                <p className="text-muted-foreground text-xs">
                  Tax is rounded once per rate on the invoice, so the invoice
                  can differ from these line amounts by one minor unit per rate.
                </p>
              )}
              {money(order.itemTotalDiscount).gt(0) && (
                <div className="text-muted-foreground flex justify-between">
                  <span>Discount</span>
                  <span>
                    &minus;{' '}
                    {formatCurrency(currencyCode, order.itemTotalDiscount)}
                  </span>
                </div>
              )}
              <Separator />
              <div className="flex justify-between text-base font-bold">
                <span>Total</span>
                <span>{formatCurrency(currencyCode, order.total)}</span>
              </div>
            </CardContent>
          </Card>

          {/* Customer review */}
          <Card className="mt-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                Customer Review
              </CardTitle>
            </CardHeader>
            <CardContent className="text-sm">
              {order.review ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-0.5">
                      {Array.from({ length: 5 }, (_, index) => (
                        <Star
                          key={index}
                          className={
                            index < order.review!.rating
                              ? 'fill-warning text-warning h-4 w-4'
                              : 'text-muted-foreground/40 h-4 w-4'
                          }
                        />
                      ))}
                    </span>
                    <span className="font-medium">{order.review.rating}/5</span>
                  </div>
                  {order.review.comment ? (
                    <p className="text-muted-foreground italic">
                      &ldquo;{order.review.comment}&rdquo;
                    </p>
                  ) : (
                    <p className="text-muted-foreground text-xs">
                      No comment left.
                    </p>
                  )}
                  <p className="text-muted-foreground text-xs">
                    Reviewed on{' '}
                    {formatDateTime(order.review.createdAt, {
                      timeZone: timezone,
                      short: true
                    })}
                  </p>
                </div>
              ) : (
                <p className="text-muted-foreground">
                  {order.status === 'completed'
                    ? 'The customer has not reviewed this order yet.'
                    : 'A review can be left once the order is completed.'}
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
