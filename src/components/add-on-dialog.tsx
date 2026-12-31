'use client'

import { Check, Minus, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { moveBetweenCheckboxes, ShortcutHint } from '~/components/keyboard'
import { useHasKeyboard } from '~/components/keyboard-context'
import { Button } from '~/components/ui/button'
import { Checkbox } from '~/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '~/components/ui/dialog'
import { Separator } from '~/components/ui/separator'
import { AddOnGroup, resolveAddOnSelection } from '~/lib/add-ons'
import { cn } from '~/lib/cn'
import { MAX_ORDER_ITEM_QUANTITY } from '~/lib/constants'
import { currencyDigits } from '~/lib/currency'
import { formatCurrency } from '~/lib/format-currency'
import { isConfirmPress } from '~/lib/keyboard-events'
import { money } from '~/lib/money'

export type AddOnDialogItem = {
  id: string
  name: string
  price: string
  addOnGroups?: AddOnGroup[] | null
}

type Haptics = {
  tap: () => void
  nudge: () => void
  error: () => void
}

const noopHaptics: Haptics = {
  tap: () => {},
  nudge: () => {},
  error: () => {}
}

const EMPTY_GROUPS: AddOnGroup[] = []

function emptySelection(groups: AddOnGroup[]): Record<string, Set<string>> {
  const next: Record<string, Set<string>> = {}
  for (const g of groups) next[g.id] = new Set()
  return next
}

/**
 * Shared add-on customization dialog used by both the customer menu and the
 * staff (app) order flows. Selection rules + pricing are sourced from
 * `resolveAddOnSelection` so every surface validates identically.
 */
export function AddOnDialog({
  open,
  onOpenChange,
  item,
  currencyCode,
  busy,
  onAdd,
  haptics = noopHaptics,
  showFooter = true,
  confirmLabel = 'Add to cart',
  maxQuantity = MAX_ORDER_ITEM_QUANTITY
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  item: AddOnDialogItem | null
  currencyCode: string
  busy: boolean
  onAdd: (itemId: string, quantity: number, addOnIds: string[] | null) => void
  haptics?: Haptics
  showFooter?: boolean
  confirmLabel?: string
  maxQuantity?: number
}) {
  const groups = item?.addOnGroups ?? EMPTY_GROUPS
  const hasKeyboard = useHasKeyboard()

  const [selected, setSelected] = useState<Record<string, Set<string>>>({})
  const [quantity, setQuantity] = useState(1)

  // Seed once per open + item id. Depend on the id, never the item object.
  // Adjust during render so the first paint after open has empty picks.
  const openItemKey = open && item ? item.id : null
  const [prevOpenItemKey, setPrevOpenItemKey] = useState(openItemKey)
  if (openItemKey !== prevOpenItemKey) {
    setPrevOpenItemKey(openItemKey)
    if (openItemKey && item) {
      setSelected(emptySelection(item.addOnGroups ?? EMPTY_GROUPS))
      setQuantity(1)
    }
  }

  const allSelectedIds = useMemo(() => {
    const ids: string[] = []
    for (const set of Object.values(selected)) {
      ids.push(...Array.from(set))
    }
    return ids
  }, [selected])

  const addOnPrice = useMemo(() => {
    if (!item) return money(0)
    const priceById = new Map(
      groups.flatMap(g => g.addOns.map(a => [a.id, a.price] as const))
    )
    return allSelectedIds.reduce(
      (acc, id) => acc.add(money(priceById.get(id) ?? 0)),
      money(0)
    )
  }, [groups, item, allSelectedIds])

  const validation = useMemo(() => {
    if (!item) return { valid: false as const, message: 'No item selected' }
    const result = resolveAddOnSelection(
      groups,
      allSelectedIds,
      currencyDigits(currencyCode)
    )
    return result.valid
      ? { valid: true as const, message: '' }
      : { valid: false as const, message: result.reason }
  }, [item, groups, allSelectedIds, currencyCode])

  const total = item
    ? money(item.price).add(addOnPrice).mul(quantity).toString()
    : '0'

  const clampQuantity = (value: number) =>
    Math.max(1, Math.min(maxQuantity, value))

  if (!item) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Customize Item</DialogTitle>
            <DialogDescription>Item not found.</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    )
  }

  const confirm = () => {
    if (!open || busy) return
    if (!validation.valid) {
      haptics.error()
      return
    }
    haptics.nudge()
    onAdd(item.id, quantity, allSelectedIds.length ? allSelectedIds : null)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[85dvh] overflow-hidden p-0"
        onKeyDown={event => {
          if (!hasKeyboard || !isConfirmPress(event)) return
          event.preventDefault()
          confirm()
        }}
      >
        <div className="p-6 pb-0">
          <DialogHeader>
            <DialogTitle>
              <span className="truncate">{item.name}</span>
            </DialogTitle>
            <DialogDescription>
              {formatCurrency(currencyCode, item.price)}
              {addOnPrice.gt(0) ? (
                <span className="text-muted-foreground">
                  {' '}
                  + {formatCurrency(currencyCode, addOnPrice.toString())}
                </span>
              ) : null}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="px-6">
          <Separator className="my-4" />
        </div>

        <div
          className="max-h-[55dvh] overflow-auto px-6"
          onKeyDown={hasKeyboard ? moveBetweenCheckboxes : undefined}
        >
          <div className="space-y-6">
            {groups.map(group => {
              const chosen = selected[group.id]?.size || 0
              const max = group.maxSelections ?? undefined
              const min = group.minSelections || 0
              const required = group.isRequired || min > 0
              const limitReached = max ? chosen >= max : false

              return (
                <section key={group.id} className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium">
                        {group.name}
                        {required ? (
                          <span className="text-muted-foreground ml-2 text-xs">
                            Required
                          </span>
                        ) : null}
                      </div>
                      <div className="text-muted-foreground text-xs">
                        {max
                          ? `Pick up to ${max}`
                          : min
                            ? `Pick at least ${min}`
                            : 'Optional'}
                      </div>
                    </div>

                    <div className="text-muted-foreground text-xs">
                      {chosen}
                      {max ? ` / ${max}` : ''}
                    </div>
                  </div>

                  <div className="space-y-2">
                    {group.addOns
                      .filter(a => a.isAvailable)
                      .map(addOn => {
                        const checked =
                          selected[group.id]?.has(addOn.id) || false
                        const disabled = !checked && limitReached
                        return (
                          <label
                            key={addOn.id}
                            className={cn(
                              'border-input flex cursor-pointer items-start justify-between gap-3 rounded-lg border p-3 text-sm',
                              disabled ? 'opacity-60' : 'hover:bg-muted/40'
                            )}
                          >
                            <div className="flex items-start gap-3">
                              <Checkbox
                                checked={checked}
                                disabled={disabled}
                                onCheckedChange={val => {
                                  haptics.tap()
                                  setSelected(prev => {
                                    const next = { ...prev }
                                    const set = new Set(next[group.id] || [])
                                    if (val) {
                                      if (
                                        group.maxSelections &&
                                        set.size >= group.maxSelections
                                      ) {
                                        return prev
                                      }
                                      set.add(addOn.id)
                                    } else {
                                      set.delete(addOn.id)
                                    }
                                    next[group.id] = set
                                    return next
                                  })
                                }}
                                aria-label={addOn.name}
                              />
                              <div className="min-w-0">
                                <div className="truncate font-medium">
                                  {addOn.name}
                                </div>
                                <div className="text-muted-foreground mt-0.5 text-xs">
                                  {formatCurrency(currencyCode, addOn.price)}
                                </div>
                              </div>
                            </div>

                            {checked ? (
                              <Check className="text-muted-foreground mt-0.5 size-4" />
                            ) : null}
                          </label>
                        )
                      })}
                  </div>
                </section>
              )
            })}
          </div>

          {!validation.valid ? (
            <div className="text-muted-foreground mt-4 text-sm">
              {validation.message}
            </div>
          ) : null}
        </div>

        {showFooter ? (
          <div className="p-6 pt-4">
            <DialogFooter className="sm:items-center">
              <div className="border-input bg-background flex items-center justify-between gap-2 rounded-md border p-1 sm:mr-auto">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => {
                    haptics.tap()
                    setQuantity(q => clampQuantity(q - 1))
                  }}
                  disabled={quantity <= 1}
                  aria-label="Decrease quantity"
                >
                  <Minus />
                </Button>
                <div className="min-w-10 text-center text-sm font-medium">
                  {quantity}
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => {
                    haptics.nudge()
                    setQuantity(q => clampQuantity(q + 1))
                  }}
                  disabled={quantity >= maxQuantity}
                  aria-label="Increase quantity"
                >
                  <Plus />
                </Button>
              </div>

              <Button
                type="button"
                onClick={confirm}
                disabled={busy || !validation.valid}
                className="w-full sm:w-auto"
              >
                {confirmLabel} · {formatCurrency(currencyCode, total)}
                <ShortcutHint keys={['mod', 'Enter']} />
              </Button>
            </DialogFooter>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
