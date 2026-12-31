'use client'

import { useQueryClient } from '@tanstack/react-query'
import {
  Loader2,
  Minus,
  Plus,
  Search,
  Settings2,
  ShoppingBag,
  Trash2
} from 'lucide-react'
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { getOrderableChargesAction } from '~/app/(app)/actions/charges'
import {
  createSessionOrderAction,
  getOrderableMenuItemsAction
} from '~/app/(app)/actions/live-sessions'
import { ChargePicker } from '~/app/(app)/app/[restaurantId]/orders/_components/charge-picker'
import { useRestaurantContext } from '~/app/(app)/app/_components/restaurant-context'
import { AddOnDialog, AddOnDialogItem } from '~/components/add-on-dialog'
import { ShortcutHint } from '~/components/keyboard'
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
import { resolveAddOnSelection } from '~/lib/add-ons'
import { cn } from '~/lib/cn'
import { MAX_ORDER_ITEM_QUANTITY } from '~/lib/constants'
import { currencyDigits } from '~/lib/currency'
import { searchDishes } from '~/lib/dish-search'
import { formatCurrency } from '~/lib/format-currency'
import { isComposing, isConfirmPress } from '~/lib/keyboard-events'
import { money } from '~/lib/money'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import {
  toastActionError,
  toastErrorMessage,
  toastSuccessMessage
} from '~/lib/toast-message'

type OrderableItem = NonNullable<
  Awaited<ReturnType<typeof getOrderableMenuItemsAction>>['data']
>[number]

type OrderLine = {
  id: string
  menuItemId: string
  name: string
  basePrice: string
  quantity: number
  addOns: { addOnId: string; name: string; price: string }[]
}

/** Exact unit price, the same sum the server stores on the order line. */
const lineUnitPrice = (line: OrderLine) =>
  line.addOns.reduce(
    (acc, addOn) => acc.add(money(addOn.price)),
    money(line.basePrice)
  )

// Stable key for an item + its add-on selection, so the same item with the
// same add-ons collapses into a single line (order-agnostic).
const addOnKey = (addOnIds: string[]) => JSON.stringify(addOnIds.slice().sort())

const isCustomizable = (item: OrderableItem) =>
  (item.addOnGroups?.length ?? 0) > 0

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
  onSuccess: (orderId: string | null) => void
}) {
  const { currencyCode } = useRestaurantContext()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  // The dish Enter adds. Nothing is selected until you type or press an arrow,
  // so a stray Enter in an empty search adds nothing.
  const [selectedIndex, setSelectedIndex] = useState(-1)
  const [discardOpen, setDiscardOpen] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [customerNotes, setCustomerNotes] = useState('')
  const [lines, setLines] = useState<OrderLine[]>([])
  const [customizeItem, setCustomizeItem] = useState<OrderableItem | null>(null)
  // Null until staff touch the list, so it shows the charges a staff order
  // starts with without an effect to seed them.
  const [pickedChargeIds, setPickedChargeIds] = useState<string[] | null>(null)

  const lineIdRef = useRef(0)
  const nextLineId = () => `line-${lineIdRef.current++}`

  const { data: menuItems, isLoading } = useSafeActionQuery(
    `orderable-menu-items-${restaurantId}`,
    getOrderableMenuItemsAction,
    { restaurantId },
    { enabled: open, staleTime: 60_000 }
  )

  const { data: charges } = useSafeActionQuery(
    `orderable-charges-${restaurantId}`,
    getOrderableChargesAction,
    { restaurantId },
    { enabled: open, staleTime: 60_000 }
  )
  const chargeIds =
    pickedChargeIds ??
    (charges ?? [])
      .filter(charge => charge.autoApplyStaff)
      .map(charge => charge.id)

  const filteredItems = useMemo(
    () => searchDishes(menuItems ?? [], search),
    [menuItems, search]
  )

  const total = lines
    .reduce(
      (acc, line) => acc.add(lineUnitPrice(line).mul(line.quantity)),
      money(0)
    )
    .toString()

  const reset = () => {
    setSearch('')
    setSelectedIndex(-1)
    setCustomerName('')
    setCustomerPhone('')
    setCustomerNotes('')
    setLines([])
    setCustomizeItem(null)
    setPickedChargeIds(null)
  }

  const { mutate: createOrder, isPending } = useSafeActionMutation(
    createSessionOrderAction,
    {
      onSuccess: order => {
        toastSuccessMessage(`Order #${order?.orderNumber ?? ''} placed`)
        queryClient.invalidateQueries({
          queryKey: [`orderable-menu-items-${restaurantId}`]
        })
        reset()
        onOpenChange(false)
        onSuccess(order?.id ?? null)
      },
      onError: err => toastActionError(err, 'Failed to place order')
    }
  )

  // Plain items (no add-ons) collapse into a single line per menu item.
  const simpleQuantity = (menuItemId: string) =>
    lines.find(line => line.menuItemId === menuItemId && !line.addOns.length)
      ?.quantity ?? 0

  const setSimpleQuantity = (item: OrderableItem, quantity: number) => {
    const clamped = Math.max(0, Math.min(MAX_ORDER_ITEM_QUANTITY, quantity))
    setLines(prev => {
      const existing = prev.find(
        line => line.menuItemId === item.id && !line.addOns.length
      )
      if (!existing) {
        if (clamped === 0) return prev
        return [
          ...prev,
          {
            id: nextLineId(),
            menuItemId: item.id,
            name: item.name,
            basePrice: item.price,
            quantity: clamped,
            addOns: []
          }
        ]
      }
      if (clamped === 0) {
        return prev.filter(line => line.id !== existing.id)
      }
      return prev.map(line =>
        line.id === existing.id ? { ...line, quantity: clamped } : line
      )
    })
  }

  const addCustomLine = (
    itemId: string,
    quantity: number,
    addOnIds: string[] | null
  ) => {
    const item = menuItems?.find(menuItem => menuItem.id === itemId)
    if (!item) return

    // Validate + resolve add-ons with the same rules the server enforces.
    const resolution = resolveAddOnSelection(
      item.addOnGroups ?? [],
      addOnIds ?? [],
      currencyDigits(currencyCode)
    )
    if (!resolution.valid) {
      toastErrorMessage(resolution.reason)
      return
    }

    const resolvedAddOns = resolution.addOns.map(addOn => ({
      addOnId: addOn.addOnId,
      name: addOn.name,
      price: addOn.price
    }))
    const key = addOnKey(resolvedAddOns.map(addOn => addOn.addOnId))

    setLines(prev => {
      // Same item with the same add-on selection increments the existing
      // line instead of appending a duplicate (mirrors the cart behaviour).
      const existing = prev.find(
        line =>
          line.menuItemId === item.id &&
          addOnKey(line.addOns.map(addOn => addOn.addOnId)) === key
      )
      if (existing) {
        return prev.map(line =>
          line.id === existing.id
            ? {
                ...line,
                quantity: Math.min(
                  MAX_ORDER_ITEM_QUANTITY,
                  line.quantity + quantity
                )
              }
            : line
        )
      }
      return [
        ...prev,
        {
          id: nextLineId(),
          menuItemId: item.id,
          name: item.name,
          basePrice: item.price,
          quantity,
          addOns: resolvedAddOns
        }
      ]
    })
    setCustomizeItem(null)
  }

  const setLineQuantity = (lineId: string, quantity: number) => {
    setLines(prev =>
      quantity <= 0
        ? prev.filter(line => line.id !== lineId)
        : prev.map(line =>
            line.id === lineId
              ? {
                  ...line,
                  quantity: Math.min(MAX_ORDER_ITEM_QUANTITY, quantity)
                }
              : line
          )
    )
  }

  const quantityOf = (item: OrderableItem) =>
    lines
      .filter(line => line.menuItemId === item.id)
      .reduce((sum, line) => sum + line.quantity, 0)

  const addOne = (item: OrderableItem) => {
    if (isCustomizable(item)) setCustomizeItem(item)
    else setSimpleQuantity(item, simpleQuantity(item.id) + 1)
  }

  /** Takes one off the dish's latest line, whichever options it has. */
  const removeOne = (item: OrderableItem) => {
    const line = lines.findLast(entry => entry.menuItemId === item.id)
    if (line) setLineQuantity(line.id, line.quantity - 1)
  }

  const selectItem = (index: number) => {
    setSelectedIndex(index)
    listRef.current?.children[index]?.scrollIntoView({ block: 'nearest' })
  }

  const handleSearchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // An input method uses Enter and the arrows to pick characters.
    if (isComposing(event.nativeEvent) || isConfirmPress(event)) return

    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      const last = filteredItems.length - 1
      selectItem(Math.max(0, Math.min(last, selectedIndex + step)))
      return
    }

    const item = filteredItems[selectedIndex]
    if (event.key !== 'Enter' || !item) return
    event.preventDefault()
    if (event.shiftKey) removeOne(item)
    else addOne(item)
    // Typing now replaces the search, ready for the next dish.
    event.currentTarget.select()
  }

  const placeOrder = () => {
    if (!open || isPending || lines.length === 0) return
    createOrder({
      restaurantId,
      sessionId,
      customerName,
      customerPhone,
      customerNotes,
      items: lines.map(line => ({
        menuItemId: line.menuItemId,
        quantity: line.quantity,
        addOnIds: line.addOns.length
          ? line.addOns.map(addOn => addOn.addOnId)
          : null
      })),
      // Until the list loads, leave it to the server's defaults.
      chargeIds: charges ? chargeIds : undefined
    })
  }

  const discard = () => {
    setDiscardOpen(false)
    reset()
    onOpenChange(false)
  }

  /** Escape, Cancel, and a click outside all ask before dropping dishes. */
  const requestClose = () => {
    if (isPending) return
    if (lines.length > 0) setDiscardOpen(true)
    else discard()
  }

  const selectedItem = filteredItems[selectedIndex]

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={nextOpen => {
          if (nextOpen) onOpenChange(true)
          else requestClose()
        }}
      >
        {/* Header and footer stay put while the body scrolls. On wide screens
            the height is fixed, so searching the menu doesn't resize the
            dialog, and each column scrolls on its own. */}
        <DialogContent
          className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl lg:h-[min(90vh,48rem)]"
          onKeyDown={event => {
            if (!isConfirmPress(event)) return
            event.preventDefault()
            placeOrder()
          }}
        >
          <DialogHeader className="border-border shrink-0 border-b px-6 pt-6 pb-4">
            <DialogTitle>Place Order for {tableName}</DialogTitle>
            <DialogDescription>
              Add items on behalf of guests. The order appears in this session
              as soon as you place it.
            </DialogDescription>
          </DialogHeader>

          <div className="grid min-h-0 flex-1 gap-4 overflow-y-auto px-6 py-5 lg:grid-cols-[1fr_18rem] lg:grid-rows-[minmax(0,1fr)] lg:overflow-hidden">
            <div className="flex min-h-0 flex-col gap-3">
              <InputGroup>
                <InputGroupAddon>
                  <Search className="size-4" />
                </InputGroupAddon>
                <InputGroupInput
                  placeholder="Search menu items…"
                  value={search}
                  onChange={event => {
                    setSearch(event.target.value)
                    setSelectedIndex(event.target.value.trim() ? 0 : -1)
                    listRef.current?.scrollTo({ top: 0 })
                  }}
                  onKeyDown={handleSearchKeyDown}
                />
              </InputGroup>
              <p role="status" className="sr-only">
                {selectedItem
                  ? `${selectedItem.name}, ${quantityOf(selectedItem)} in order`
                  : ''}
              </p>

              <div
                ref={listRef}
                className="max-h-96 min-h-0 space-y-2 overflow-y-auto pr-1 lg:max-h-none lg:flex-1"
              >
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
                  filteredItems.map((item, index) => {
                    const customizable = isCustomizable(item)
                    const quantity = simpleQuantity(item.id)
                    return (
                      <div
                        key={item.id}
                        className={cn(
                          'border-input flex items-center justify-between gap-3 rounded-lg border p-3',
                          index === selectedIndex &&
                            'pointer-fine:border-ring pointer-fine:bg-muted/50'
                        )}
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

                        {customizable ? (
                          <Button
                            size="sm"
                            variant="outline"
                            className="shrink-0"
                            onClick={() => setCustomizeItem(item)}
                          >
                            <Settings2 className="mr-1 size-3.5" />
                            Customize
                          </Button>
                        ) : quantity > 0 ? (
                          <div className="flex shrink-0 items-center gap-1">
                            <Button
                              size="icon"
                              variant="outline"
                              className="size-8"
                              aria-label={
                                quantity === 1
                                  ? `Remove ${item.name}`
                                  : `Decrease quantity of ${item.name}`
                              }
                              onClick={() =>
                                setSimpleQuantity(item, quantity - 1)
                              }
                            >
                              {quantity === 1 ? (
                                <Trash2
                                  className="text-destructive size-3.5"
                                  aria-hidden
                                />
                              ) : (
                                <Minus className="size-3.5" aria-hidden />
                              )}
                            </Button>
                            <span
                              className="w-7 text-center font-mono text-sm"
                              aria-live="polite"
                              aria-atomic="true"
                            >
                              {quantity}
                            </span>
                            <Button
                              size="icon"
                              variant="outline"
                              className="size-8"
                              aria-label={`Increase quantity of ${item.name}`}
                              onClick={() =>
                                setSimpleQuantity(item, quantity + 1)
                              }
                              disabled={quantity >= MAX_ORDER_ITEM_QUANTITY}
                            >
                              <Plus className="size-3.5" aria-hidden />
                            </Button>
                          </div>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setSimpleQuantity(item, 1)}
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

            <div className="min-h-0 space-y-4 rounded-lg border p-4 lg:overflow-y-auto">
              <div>
                <p className="text-sm font-semibold">Order Summary</p>
                <p className="text-muted-foreground text-xs">
                  {lines.length} item{lines.length === 1 ? '' : 's'}
                </p>
              </div>

              <div className="max-h-44 space-y-3 overflow-y-auto">
                {lines.length === 0 ? (
                  <p className="text-muted-foreground text-sm">
                    Select items from the menu.
                  </p>
                ) : (
                  lines.map(line => (
                    <div key={line.id} className="space-y-1 text-sm">
                      <div className="flex items-start justify-between gap-2">
                        <span className="min-w-0 flex-1 truncate">
                          {line.name}
                        </span>
                        <span className="shrink-0 font-medium">
                          {formatCurrency(
                            currencyCode,
                            lineUnitPrice(line).mul(line.quantity).toString()
                          )}
                        </span>
                      </div>

                      {line.addOns.length > 0 && (
                        <p className="text-muted-foreground truncate text-xs">
                          {line.addOns.map(addOn => addOn.name).join(', ')}
                        </p>
                      )}

                      <div className="flex items-center gap-1">
                        <Button
                          size="icon"
                          variant="outline"
                          className="size-6"
                          aria-label={
                            line.quantity === 1
                              ? `Remove ${line.name}`
                              : `Decrease quantity of ${line.name}`
                          }
                          onClick={() =>
                            setLineQuantity(line.id, line.quantity - 1)
                          }
                        >
                          {line.quantity === 1 ? (
                            <Trash2
                              className="text-destructive size-3"
                              aria-hidden
                            />
                          ) : (
                            <Minus className="size-3" aria-hidden />
                          )}
                        </Button>
                        <span
                          className="w-6 text-center font-mono text-xs"
                          aria-live="polite"
                          aria-atomic="true"
                        >
                          {line.quantity}
                        </span>
                        <Button
                          size="icon"
                          variant="outline"
                          className="size-6"
                          aria-label={`Increase quantity of ${line.name}`}
                          onClick={() =>
                            setLineQuantity(line.id, line.quantity + 1)
                          }
                          disabled={line.quantity >= MAX_ORDER_ITEM_QUANTITY}
                        >
                          <Plus className="size-3" aria-hidden />
                        </Button>
                      </div>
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
                  Taxes and charges are calculated when the order is placed.
                </p>
              </div>

              <ChargePicker
                options={charges ?? []}
                selected={chargeIds}
                onChange={setPickedChargeIds}
                currencyCode={currencyCode}
                disabled={isPending}
              />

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

          <DialogFooter className="border-border bg-popover shrink-0 border-t px-6 py-4">
            <Button
              variant="outline"
              disabled={isPending}
              onClick={requestClose}
            >
              Cancel
            </Button>
            <Button
              disabled={isPending || lines.length === 0}
              onClick={placeOrder}
            >
              {isPending && <Loader2 className="mr-2 size-4 animate-spin" />}
              Place Order
              <ShortcutHint keys={['mod', 'Enter']} />
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard This Order?</AlertDialogTitle>
            <AlertDialogDescription>
              The dishes you added for {tableName} are not placed yet.
              Discarding removes them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Editing</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={discard}>
              Discard Order
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AddOnDialog
        open={!!customizeItem}
        onOpenChange={nextOpen => {
          if (!nextOpen) setCustomizeItem(null)
        }}
        item={customizeItem as AddOnDialogItem | null}
        currencyCode={currencyCode}
        busy={isPending}
        confirmLabel="Add to Order"
        maxQuantity={MAX_ORDER_ITEM_QUANTITY}
        onAdd={addCustomLine}
      />
    </>
  )
}
