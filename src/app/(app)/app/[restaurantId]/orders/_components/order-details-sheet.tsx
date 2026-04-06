'use client'

import { format } from 'date-fns'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription
} from '~/components/ui/sheet'
import { Badge } from '~/components/ui/badge'
import { Separator } from '~/components/ui/separator'
import { Button } from '~/components/ui/button'
import { updateOrderStatusAction } from '~/app/(app)/actions/orders'
import { useSafeActionMutation } from '~/lib/safe-action-client'
import { toast } from 'sonner'
import { useQueryClient } from '@tanstack/react-query'
import { salesOrderStatusEnum } from '~/db/schema'
import { Loader2 } from 'lucide-react'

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

  const { mutate: updateStatus, isPending: isUpdating } = useSafeActionMutation(updateOrderStatusAction, {
    onSuccess: (data, variables) => {
      if (data?.success) {
        toast.success(`Order marked as ${variables.status}`)
        queryClient.invalidateQueries({ queryKey: [`orders-${order?.restaurantId}`] })
      }
    },
    onError: (err) => {
      toast.error(err.message || 'Failed to update status')
    }
  })

  if (!order) return null

  const items = order.items || []

  const handleUpdateStatus = (status: (typeof salesOrderStatusEnum.enumValues)[number]) => {
    updateStatus({ orderId: order.id, status })
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'bg-warning/15 text-warning border-warning/20'
      case 'preparing': return 'bg-info/15 text-info border-info/20'
      case 'ready': return 'bg-success/15 text-success border-success/20'
      case 'completed': return 'bg-muted text-muted-foreground border-border'
      case 'cancelled': return 'bg-destructive/15 text-destructive border-destructive/20'
      default: return ''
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
              <Badge variant="outline" className={`font-medium ${getStatusColor(order.status || 'pending')}`}>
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
        <div className="px-6 py-2 border-y bg-muted/20">
          <div className="flex flex-wrap gap-2 py-2">
            {order.status === 'pending' && (
              <Button size="sm" variant="default" onClick={() => handleUpdateStatus('preparing')} disabled={isUpdating}>
                {isUpdating ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
                Start Preparing
              </Button>
            )}
            {order.status === 'preparing' && (
              <Button size="sm" variant="default" className="bg-success hover:bg-success/90 text-success-foreground" onClick={() => handleUpdateStatus('ready')} disabled={isUpdating}>
                {isUpdating ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
                Mark Ready
              </Button>
            )}
            {order.status === 'ready' && (
              <Button size="sm" variant="default" onClick={() => handleUpdateStatus('completed')} disabled={isUpdating}>
                {isUpdating ? <Loader2 className="h-4 w-4 animate-spin mr-1" /> : null}
                Complete Order
              </Button>
            )}
            {['pending', 'preparing'].includes(order.status || 'pending') && (
              <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => handleUpdateStatus('cancelled')} disabled={isUpdating}>
                Cancel
              </Button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6">
          <div className="space-y-6 py-4">
            {/* Customer Info */}
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Customer Details
              </h3>
              <div className="rounded-lg border bg-muted/30 p-3 text-sm">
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
                    <div className="text-xs italic text-muted-foreground">
                      "{order.customerNotes}"
                    </div>
                  </>
                )}
              </div>
            </section>

            {/* Order Items */}
            <section className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Order Items ({items.length})
              </h3>
              <div className="space-y-4">
                {items.map((item: any) => (
                  <div key={item.id} className="flex flex-col gap-1 text-sm">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 font-medium italic text-gray-900">
                        <span className="mr-2 text-muted-foreground">
                          {item.quantity}x
                        </span>
                        {item.itemName}
                      </div>
                      <div className="font-medium text-foreground">
                        ${parseFloat(item.total).toFixed(2)}
                      </div>
                    </div>

                    {/* Add-ons */}
                    {item.addOns && item.addOns.length > 0 && (
                      <div className="ml-6 space-y-0.5 text-xs text-muted-foreground">
                        {item.addOns.map((addon: any) => (
                          <div key={addon.id} className="flex justify-between">
                            <span>+ {addon.addOnName}</span>
                            <span>
                              ${parseFloat(addon.unitPrice).toFixed(2)}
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
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span>${parseFloat(order.itemSubtotal).toFixed(2)}</span>
                </div>

                {/* Individual Taxes */}
                {items.some((i: any) => i.taxRates?.length > 0) && (
                  <div className="space-y-1 pt-1">
                    <div className="text-xs font-medium text-muted-foreground">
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
                        className="flex justify-between pl-2 text-xs text-muted-foreground/80"
                      >
                        <span>{name}</span>
                        <span>${amount.toFixed(2)}</span>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex justify-between pt-2 text-base font-bold text-foreground">
                  <span>Total</span>
                  <span>${parseFloat(order.total).toFixed(2)}</span>
                </div>
              </div>
            </section>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
