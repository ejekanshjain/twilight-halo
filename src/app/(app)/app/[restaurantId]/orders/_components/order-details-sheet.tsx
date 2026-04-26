'use client'

import { useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { updateOrderStatusAction } from '~/app/(app)/actions/orders'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { Separator } from '~/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle
} from '~/components/ui/sheet'
import { salesOrderStatusEnum } from '~/db/schema'
import { formatCurrency } from '~/lib/format-currency'
import { useSafeActionMutation } from '~/lib/safe-action-client'
import { useRestaurantContext } from '../../../components/restaurant-context'

interface OrderDetailsSheetProps {
  order: any | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function OrderDetailsSheet({
  order,
  open,
  onOpenChange
}: OrderDetailsSheetProps) {
  const queryClient = useQueryClient()
  const { id: restaurantId, currencyCode } = useRestaurantContext()

  const { mutate: updateStatus, isPending: isUpdating } = useSafeActionMutation(
    updateOrderStatusAction,
    {
      onSuccess: (data, variables) => {
        if (data?.success) {
          toast.success(`Order marked as ${variables.status}`)
          queryClient.invalidateQueries({
            queryKey: [`orders-${order?.restaurantId}`]
          })
        }
      },
      onError: err => {
        toast.error(err.message || 'Failed to update status')
      }
    }
  )

  if (!order) return null

  const items = order.items || []

  const handleUpdateStatus = (
    status: (typeof salesOrderStatusEnum.enumValues)[number]
  ) => {
    updateStatus({ orderId: order.id, restaurantId, status })
  }

  const getStatusColor = (status: string) => {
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

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="flex w-full flex-col p-0 sm:max-w-md">
        <SheetHeader className="p-6 pb-2">
          <div className="flex items-center justify-between">
            <SheetTitle className="text-xl">
              Order #{order.orderNumber}
            </SheetTitle>
            <div className="flex gap-2">
              <Badge
                variant="outline"
                className={`font-medium ${getStatusColor(order.status || 'pending')}`}
              >
                {(order.status || 'pending').toUpperCase()}
              </Badge>
              <Badge variant="outline" className="font-mono">
                {order.table?.name || 'Table N/A'}
              </Badge>
            </div>
          </div>
          <SheetDescription>
            Placed on {format(new Date(order.createdAt), 'PPPP p')}
          </SheetDescription>
        </SheetHeader>

        {/* Action Bar */}
        <div className="bg-muted/20 border-y px-6 py-2">
          <div className="flex flex-wrap gap-2 py-2">
            {order.status === 'pending' && (
              <Button
                size="sm"
                variant="default"
                onClick={() => handleUpdateStatus('preparing')}
                disabled={isUpdating}
              >
                {isUpdating ? (
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                ) : null}
                Start Preparing
              </Button>
            )}
            {order.status === 'preparing' && (
              <Button
                size="sm"
                variant="default"
                className="bg-success hover:bg-success/90 text-success-foreground"
                onClick={() => handleUpdateStatus('ready')}
                disabled={isUpdating}
              >
                {isUpdating ? (
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                ) : null}
                Mark Ready
              </Button>
            )}
            {order.status === 'ready' && (
              <Button
                size="sm"
                variant="default"
                onClick={() => handleUpdateStatus('completed')}
                disabled={isUpdating}
              >
                {isUpdating ? (
                  <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                ) : null}
                Complete Order
              </Button>
            )}
            {['pending', 'preparing'].includes(order.status || 'pending') && (
              <Button
                size="sm"
                variant="ghost"
                className="text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={() => handleUpdateStatus('cancelled')}
                disabled={isUpdating}
              >
                Cancel
              </Button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6">
          <div className="space-y-6 py-4">
            {/* Customer Info */}
            <section className="space-y-2">
              <h3 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                Customer Details
              </h3>
              <div className="bg-muted/30 rounded-lg border p-3 text-sm">
                <div className="font-medium">{order.customerName}</div>
                <div className="text-muted-foreground">
                  {order.customerPhone}
                </div>
                {order.customerEmail && (
                  <div className="text-muted-foreground">
                    {order.customerEmail}
                  </div>
                )}
                {order.customerNotes && (
                  <>
                    <Separator className="my-2" />
                    <div className="text-muted-foreground text-xs italic">
                      "{order.customerNotes}"
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* Order Items */}
            <section className="space-y-3">
              <h3 className="text-muted-foreground text-xs font-semibold tracking-wider uppercase">
                Order Items ({items.length})
              </h3>
              <div className="space-y-4">
                {items.map((item: any) => (
                  <div key={item.id} className="flex flex-col gap-1 text-sm">
                    <div className="flex items-start justify-between gap-4">
                      <div className="text-foreground flex-1 font-medium italic">
                        <span className="text-muted-foreground mr-2">
                          {item.quantity}x
                        </span>
                        {item.itemName}
                      </div>
                      <div className="text-foreground font-medium">
                        {formatCurrency(currencyCode, item.total)}
                      </div>
                    </div>

                    {/* Add-ons */}
                    {item.addOns && item.addOns.length > 0 && (
                      <div className="text-muted-foreground ml-6 space-y-0.5 text-xs">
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
                  </div>
                ))}
              </div>
            </section>

            <Separator />

            {/* Price Summary */}
            <section className="space-y-2 pb-6">
              <div className="space-y-1.5 text-sm">
                <div className="text-muted-foreground flex justify-between">
                  <span>Subtotal</span>
                  <span>
                    {formatCurrency(currencyCode, order.itemSubtotal)}
                  </span>
                </div>

                {/* Individual Taxes */}
                {items.some((i: any) => i.taxRates?.length > 0) && (
                  <div className="space-y-1 pt-1">
                    <div className="text-muted-foreground text-xs font-medium">
                      Taxes
                    </div>
                    {Array.from(
                      items.reduce((acc: Map<string, number>, item: any) => {
                        item.taxRates?.forEach((tr: any) => {
                          const current = acc.get(tr.name) || 0
                          // Simplified tax breakdown for display
                          const rateRatio =
                            parseFloat(tr.rate) /
                            (item.taxRates.reduce(
                              (s: number, r: any) => s + parseFloat(r.rate),
                              0
                            ) || 1)
                          acc.set(
                            tr.name,
                            current + parseFloat(item.totalTax) * rateRatio
                          )
                        })
                        return acc
                      }, new Map())
                    ).map(([name, amount]: any) => (
                      <div
                        key={name}
                        className="text-muted-foreground/80 flex justify-between pl-2 text-xs"
                      >
                        <span>{name}</span>
                        <span>{formatCurrency(currencyCode, amount)}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="text-foreground flex justify-between pt-2 text-base font-bold">
                  <span>Total</span>
                  <span>{formatCurrency(currencyCode, order.total)}</span>
                </div>
              </div>
            </section>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
