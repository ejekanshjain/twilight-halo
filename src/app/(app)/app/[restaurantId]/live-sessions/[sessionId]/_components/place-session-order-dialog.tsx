'use client'

import { useQueryClient } from '@tanstack/react-query'
import { Loader2, Minus, Plus, Search, ShoppingBag, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import {
  createSessionOrderAction,
  getOrderableMenuItemsAction
} from '~/app/(app)/actions/live-sessions'
import { Button } from '~/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '~/components/ui/dialog'
import { Field, FieldContent, FieldLabel } from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput
} from '~/components/ui/input-group'
import { Textarea } from '~/components/ui/textarea'
import { formatCurrency } from '~/lib/format-currency'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import { useRestaurantContext } from '../../../../components/restaurant-context'

type Quantities = Record<string, number>

export function PlaceSessionOrderDialog({
  open,
  onOpenChange,
  restaurantId,
  sessionId,
  tableName,
  onSuccess
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  restaurantId: string
  sessionId: string
  tableName: string
  onSuccess: () => void
}) {
  const { currencyCode } = useRestaurantContext()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerNotes, setCustomerNotes] = useState('')
  const [quantities, setQuantities] = useState<Quantities>({})

  const { data: menuItems, isLoading } = useSafeActionQuery(
    `orderable-menu-items-${restaurantId}`,
    getOrderableMenuItemsAction,
    { restaurantId },
    { enabled: open, staleTime: 30_000 }
  )

  const filteredItems = useMemo(() => {
    const needle = search.trim().toLowerCase()
    if (!needle) return menuItems ?? []
    return (menuItems ?? []).filter(item => {
      return (
        item.name.toLowerCase().includes(needle) ||
        (item.categoryName ?? '').toLowerCase().includes(needle)
      )
    })
  }, [menuItems, search])

  const selectedItems = useMemo(() => {
    return Object.entries(quantities)
      .filter(([, quantity]) => quantity > 0)
      .map(([menuItemId, quantity]) => {
        const item = menuItems?.find(item => item.id === menuItemId)
        return item ? { item, quantity } : null
      })
      .filter(Boolean) as {
      item: NonNullable<typeof menuItems>[number]
      quantity: number
    }[]
  }, [menuItems, quantities])

  const total = selectedItems.reduce(
    (acc, row) => acc + Number(row.item.price) * row.quantity,
    0
  )

  const reset = () => {
    setSearch('')
    setCustomerName('')
    setCustomerPhone('')
    setCustomerNotes('')
    setQuantities({})
  }

  const { mutate: createOrder, isPending } = useSafeActionMutation(
    createSessionOrderAction,
    {
      onSuccess: order => {
        toast.success(`Order #${order?.orderNumber ?? ''} placed`)
        queryClient.invalidateQueries({
          queryKey: [`orderable-menu-items-${restaurantId}`]
        })
        reset()
        onOpenChange(false)
        onSuccess()
      },
      onError: err => toast.error(err.message || 'Failed to place order')
    }
  )

  const setQuantity = (itemId: string, quantity: number) => {
    setQuantities(prev => ({
      ...prev,
      [itemId]: Math.max(0, Math.min(99, quantity))
    }))
  }

  return (
    <Dialog
      open={open}
      onOpenChange={nextOpen => {
        if (!nextOpen && !isPending) reset()
        onOpenChange(nextOpen)
      }}
    >
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Place order for {tableName}</DialogTitle>
          <DialogDescription>
            Add items for guests from the staff side. The order will appear in
            this live session immediately.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 lg:grid-cols-[1fr_18rem]">
          <div className="space-y-3">
            <InputGroup>
              <InputGroupAddon>
                <Search className="size-4" />
              </InputGroupAddon>
              <InputGroupInput
                placeholder="Search menu items..."
                value={search}
                onChange={event => setSearch(event.target.value)}
              />
            </InputGroup>

            <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
              {isLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="text-muted-foreground size-5 animate-spin" />
                </div>
              ) : filteredItems.length === 0 ? (
                <div className="text-muted-foreground flex flex-col items-center justify-center rounded-lg border border-dashed py-16 text-sm">
                  <ShoppingBag className="mb-2 size-8 opacity-40" />
                  No available items found.
                </div>
              ) : (
                filteredItems.map(item => {
                  const quantity = quantities[item.id] ?? 0
                  return (
                    <div
                      key={item.id}
                      className="border-input flex items-center justify-between gap-3 rounded-lg border p-3"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {item.name}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {item.categoryName ?? 'Uncategorized'} ·{' '}
                          {formatCurrency(currencyCode, item.price)}
                        </p>
                      </div>

                      {quantity > 0 ? (
                        <div className="flex shrink-0 items-center gap-1">
                          <Button
                            size="icon"
                            variant="outline"
                            className="size-8"
                            onClick={() => setQuantity(item.id, quantity - 1)}
                          >
                            {quantity === 1 ? (
                              <Trash2 className="text-destructive size-3.5" />
                            ) : (
                              <Minus className="size-3.5" />
                            )}
                          </Button>
                          <span className="w-7 text-center font-mono text-sm">
                            {quantity}
                          </span>
                          <Button
                            size="icon"
                            variant="outline"
                            className="size-8"
                            onClick={() => setQuantity(item.id, quantity + 1)}
                          >
                            <Plus className="size-3.5" />
                          </Button>
                        </div>
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setQuantity(item.id, 1)}
                        >
                          <Plus className="mr-1 size-3.5" />
                          Add
                        </Button>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>

          <div className="space-y-4 rounded-lg border p-4">
            <div>
              <p className="text-sm font-semibold">Order summary</p>
              <p className="text-muted-foreground text-xs">
                {selectedItems.length} selected item
                {selectedItems.length === 1 ? '' : 's'}
              </p>
            </div>

            <div className="max-h-36 space-y-2 overflow-y-auto">
              {selectedItems.length === 0 ? (
                <p className="text-muted-foreground text-sm">
                  Select items from the menu.
                </p>
              ) : (
                selectedItems.map(row => (
                  <div
                    key={row.item.id}
                    className="flex justify-between gap-2 text-sm"
                  >
                    <span className="min-w-0 truncate">
                      {row.quantity}x {row.item.name}
                    </span>
                    <span className="shrink-0 font-medium">
                      {formatCurrency(
                        currencyCode,
                        Number(row.item.price) * row.quantity
                      )}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="border-t pt-3">
              <div className="flex justify-between text-base font-semibold">
                <span>Approx. total</span>
                <span>{formatCurrency(currencyCode, total)}</span>
              </div>
              <p className="text-muted-foreground mt-1 text-xs">
                Taxes are calculated when the order is placed.
              </p>
            </div>

            <Field>
              <FieldLabel>Guest name</FieldLabel>
              <FieldContent>
                <Input
                  placeholder={`${tableName} guest`}
                  value={customerName}
                  onChange={event => setCustomerName(event.target.value)}
                />
              </FieldContent>
            </Field>

            <Field>
              <FieldLabel>Phone</FieldLabel>
              <FieldContent>
                <Input
                  placeholder="Optional"
                  value={customerPhone}
                  onChange={event => setCustomerPhone(event.target.value)}
                />
              </FieldContent>
            </Field>

            <Field>
              <FieldLabel>Notes</FieldLabel>
              <FieldContent>
                <Textarea
                  placeholder="Kitchen or service notes"
                  value={customerNotes}
                  onChange={event => setCustomerNotes(event.target.value)}
                />
              </FieldContent>
            </Field>
          </div>
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            disabled={isPending}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            disabled={isPending || selectedItems.length === 0}
            onClick={() =>
              createOrder({
                restaurantId,
                sessionId,
                customerName,
                customerPhone,
                customerNotes,
                items: selectedItems.map(row => ({
                  menuItemId: row.item.id,
                  quantity: row.quantity
                }))
              })
            }
          >
            {isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
            Place Order
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
