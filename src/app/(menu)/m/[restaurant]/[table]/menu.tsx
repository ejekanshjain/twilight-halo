'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import {
  Check,
  Clock,
  Drumstick,
  Egg,
  Leaf,
  Minus,
  Plus,
  ReceiptText,
  Search,
  ShoppingBasket,
  SlidersHorizontal,
  UtensilsCrossed
} from 'lucide-react'
import Image from 'next/image'
import { FC, useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useWebHaptics } from 'web-haptics/react'
import {
  addToCart,
  getCartItems,
  removeCartItem,
  updateCartItemQuantity
} from '~/app/(menu)/actions/cart'
import {
  createOrderAction,
  getRecentGuestOrdersAction
} from '~/app/(menu)/actions/order'
import {
  CheckoutInput,
  checkoutSchema
} from '~/app/(menu)/actions/order.validation'
import { Button } from '~/components/ui/button'
import { Card } from '~/components/ui/card'
import { Checkbox } from '~/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '~/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import {
  Field,
  FieldContent,
  FieldError,
  FieldLabel
} from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput
} from '~/components/ui/input-group'
import { Separator } from '~/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle
} from '~/components/ui/sheet'
import { cn } from '~/lib/cn'
import { MAX_CART_ITEM_QUANTITY } from '~/lib/constants'
import { formatCurrency } from '~/lib/format-currency'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import { toastErrorMessage } from '~/lib/toast-message'
import { MenuData } from './types'

type CartItem = {
  id: string
  itemId: string
  name: string
  quantity: number
  price: number
  compareAtPrice?: number | null
  imageUrl?: string | null
  imageAltText?: string | null
  addOns?: {
    id: string
    addOnId: string
    name: string
    price: number
    groupId: string
  }[]
  error: boolean
}

type MenuItem = MenuData['menuItems'][number]['items'][number]
type MenuCategory = MenuData['menuItems'][number]
type CartInput = { restaurantId: string; tableId: string }
type RecentGuestOrder = {
  id: string
  orderNumber: string
  status: 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'
  createdAt: Date | string
  total: string
  items: { itemName: string; quantity: number }[]
}

type MenuScreen = 'menu' | 'orders'

function getOrderStatusConfig(status: RecentGuestOrder['status']) {
  switch (status) {
    case 'pending':
      return {
        label: 'Order received',
        Icon: Clock,
        className: 'border-warning/25 bg-warning/10 text-warning'
      }
    case 'preparing':
      return {
        label: 'Preparing your meal',
        Icon: Drumstick,
        className: 'border-info/25 bg-info/10 text-info'
      }
    case 'ready':
      return {
        label: 'Ready for pickup',
        Icon: Check,
        className: 'border-success/25 bg-success/10 text-success'
      }
    case 'completed':
      return {
        label: 'Completed',
        Icon: Check,
        className: 'border-border bg-muted text-muted-foreground'
      }
    case 'cancelled':
      return {
        label: 'Cancelled',
        Icon: Minus,
        className: 'border-destructive/25 bg-destructive/10 text-destructive'
      }
    default:
      return {
        label: 'Order received',
        Icon: Clock,
        className: 'border-primary/25 bg-primary/10 text-primary'
      }
  }
}

type Haptics = {
  tap: () => void
  nudge: () => void
  success: () => void
  error: () => void
}

const CART_QUERY_KEY = 'menu-cart-items'
const RECENT_ORDERS_QUERY_KEY = 'menu-recent-guest-orders'

function money(currencyCode: string, amount: number) {
  return formatCurrency(currencyCode, amount)
}

function clampQuantity(value: number) {
  return Math.max(0, Math.min(MAX_CART_ITEM_QUANTITY, value))
}

function getTypeMeta(type: MenuItem['type']): {
  label: string
  Icon: typeof Leaf
  className: string
  markerBorderClassName: string
  markerDotClassName: string
} {
  switch (type) {
    case 'veg':
      return {
        label: 'Vegetarian',
        Icon: Leaf,
        className: 'text-success',
        markerBorderClassName: 'border-success',
        markerDotClassName: 'bg-success'
      }
    case 'vegan':
      return {
        label: 'Vegan',
        Icon: Leaf,
        className: 'text-success',
        markerBorderClassName: 'border-success',
        markerDotClassName: 'bg-success'
      }
    case 'egg':
      return {
        label: 'Contains egg',
        Icon: Egg,
        className: 'text-warning',
        markerBorderClassName: 'border-warning',
        markerDotClassName: 'bg-warning'
      }
    case 'non_veg':
      return {
        label: 'Non-vegetarian',
        Icon: Drumstick,
        className: 'text-destructive',
        markerBorderClassName: 'border-destructive',
        markerDotClassName: 'bg-destructive'
      }
    default:
      return {
        label: String(type),
        Icon: Leaf,
        className: 'text-muted-foreground',
        markerBorderClassName: 'border-muted-foreground',
        markerDotClassName: 'bg-muted-foreground'
      }
  }
}

function normalize(s: string) {
  return s.trim().toLowerCase()
}

function sumAddOns(addOns?: CartItem['addOns']) {
  if (!addOns?.length) return 0
  return addOns.reduce((acc, a) => acc + (Number(a.price) || 0), 0)
}

function groupByCategory(
  categories: MenuCategory[],
  predicate: (item: MenuItem) => boolean
) {
  return categories
    .map(cat => ({
      category: cat,
      items: cat.items.filter(predicate)
    }))
    .filter(group => group.items.length > 0)
}

function useDebouncedInvalidateCart(
  queryClient: ReturnType<typeof useQueryClient>,
  input: CartInput
) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [])

  return (delayMs = 300) => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => {
      queryClient.invalidateQueries({ queryKey: [CART_QUERY_KEY, input] })
    }, delayMs)
  }
}

export const Menu: FC<{ data: MenuData }> = ({ data }) => {
  const enableCart = data.restaurant.enableOrdering
  const queryClient = useQueryClient()
  const cartInput = useMemo(
    () => ({ restaurantId: data.restaurant.id, tableId: data.table.id }),
    [data.restaurant.id, data.table.id]
  )

  const { trigger: triggerHaptic } = useWebHaptics()
  const haptics = useMemo<Haptics>(() => {
    return {
      tap: () => {
        triggerHaptic(10, { intensity: 0.35 })
      },
      nudge: () => {
        triggerHaptic('nudge')
      },
      success: () => {
        triggerHaptic('success')
      },
      error: () => {
        triggerHaptic('error')
      }
    }
  }, [triggerHaptic])

  const invalidateCartDebounced = useDebouncedInvalidateCart(
    queryClient,
    cartInput
  )

  const [activeCategoryId, setActiveCategoryId] = useState(
    data.menuItems[0]?.id
  )
  const [search, setSearch] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [selectedTypes, setSelectedTypes] = useState<Set<MenuItem['type']>>(
    () => new Set()
  )
  const filterCount = selectedTypes.size

  const menuItemById = useMemo(() => {
    const map = new Map<string, MenuItem>()
    for (const category of data.menuItems) {
      for (const item of category.items) {
        map.set(item.id, item)
      }
    }
    return map
  }, [data.menuItems])

  const { data: cartItems, isPending: cartPending } = useSafeActionQuery(
    CART_QUERY_KEY,
    getCartItems,
    cartInput,
    {
      enabled: enableCart,
      staleTime: 5_000,
      refetchOnWindowFocus: false
    }
  )

  const typedCartItems = useMemo(
    () => (cartItems || []) as CartItem[],
    [cartItems]
  )

  const cartTotals = useMemo(() => {
    const items = typedCartItems.filter(i => !i.error && i.quantity > 0)
    const itemCount = items.reduce((acc, i) => acc + i.quantity, 0)
    const subtotal = items.reduce(
      (acc, i) => acc + (i.price + sumAddOns(i.addOns)) * i.quantity,
      0
    )
    return { itemCount, subtotal }
  }, [typedCartItems])

  const simpleCartItemByMenuItemId = useMemo(() => {
    const map = new Map<string, CartItem>()
    for (const ci of typedCartItems) {
      const hasAddOns = (ci.addOns?.length || 0) > 0
      if (!ci.error && ci.quantity > 0 && !hasAddOns) {
        map.set(ci.itemId, ci)
      }
    }
    return map
  }, [typedCartItems])

  const { mutate: mutateAddToCart, isPending: addPending } =
    useSafeActionMutation(addToCart, {
      onMutate: async input => {
        if (!enableCart) return

        await queryClient.cancelQueries({
          queryKey: [CART_QUERY_KEY, cartInput]
        })

        const previous = queryClient.getQueryData<CartItem[]>([
          CART_QUERY_KEY,
          cartInput
        ])

        const item = menuItemById.get(input.itemId)
        if (!previous || !item) return { previous }

        const addOnIds = (input.addOnIds || []).slice().sort()
        const addOnKey = JSON.stringify(addOnIds)

        const next = [...previous]

        const existingIdx = next.findIndex(ci => {
          if (ci.itemId !== input.itemId) return false
          const existingAddOns = (ci.addOns || [])
            .map(a => a.addOnId)
            .slice()
            .sort()
          return JSON.stringify(existingAddOns) === addOnKey
        })

        if (existingIdx >= 0) {
          const existing = next[existingIdx]!
          next[existingIdx] = {
            ...existing,
            quantity: clampQuantity(existing.quantity + input.quantity)
          }
        } else {
          const optimisticId = `optimistic-${Date.now()}`
          const itemImage = item.images?.[0]
          const addOns: CartItem['addOns'] = []

          if (addOnIds.length && item.addOnGroups?.length) {
            const addOnById = new Map(
              item.addOnGroups.flatMap(group =>
                group.addOns.map(addOn => [
                  addOn.id,
                  { addOn, groupId: group.id }
                ])
              )
            )
            for (const addOnId of addOnIds) {
              const found = addOnById.get(addOnId)
              if (!found) continue
              addOns.push({
                id: `optimistic-addon-${addOnId}`,
                addOnId,
                name: found.addOn.name,
                price: Number(found.addOn.price),
                groupId: found.groupId
              })
            }
          }

          next.unshift({
            id: optimisticId,
            itemId: item.id,
            name: item.name,
            quantity: clampQuantity(input.quantity),
            price: Number(item.price),
            compareAtPrice: item.compareAtPrice
              ? Number(item.compareAtPrice)
              : undefined,
            imageUrl: itemImage?.url,
            imageAltText: itemImage?.altText,
            addOns,
            error: false
          })
        }

        queryClient.setQueryData([CART_QUERY_KEY, cartInput], next)

        return { previous }
      },
      onError: (err, _input, ctx) => {
        haptics.error()
        const previous = (ctx as { previous?: CartItem[] } | undefined)
          ?.previous
        if (previous) {
          queryClient.setQueryData([CART_QUERY_KEY, cartInput], previous)
        }
        toastErrorMessage(err.message)
      },
      onSettled: () => {
        invalidateCartDebounced(350)
      }
    })

  const { mutate: mutateUpdateQty, isPending: updatePending } =
    useSafeActionMutation(updateCartItemQuantity, {
      onMutate: async input => {
        if (!enableCart) return
        await queryClient.cancelQueries({
          queryKey: [CART_QUERY_KEY, cartInput]
        })

        const previous = queryClient.getQueryData<CartItem[]>([
          CART_QUERY_KEY,
          cartInput
        ])
        if (!previous) return { previous }

        const next = previous
          .map(ci => {
            if (ci.id !== input.cartItemId) return ci
            const nextQty = clampQuantity(input.quantity)
            return { ...ci, quantity: nextQty }
          })
          .filter(ci => ci.quantity > 0)

        queryClient.setQueryData([CART_QUERY_KEY, cartInput], next)
        return { previous }
      },
      onError: (err, _input, ctx) => {
        haptics.error()
        const previous = (ctx as { previous?: CartItem[] } | undefined)
          ?.previous
        if (previous) {
          queryClient.setQueryData([CART_QUERY_KEY, cartInput], previous)
        }
        toastErrorMessage(err.message)
      },
      onSettled: () => {
        invalidateCartDebounced(350)
      }
    })

  const { mutate: mutateRemove, isPending: removePending } =
    useSafeActionMutation(removeCartItem, {
      onMutate: async input => {
        if (!enableCart) return
        await queryClient.cancelQueries({
          queryKey: [CART_QUERY_KEY, cartInput]
        })
        const previous = queryClient.getQueryData<CartItem[]>([
          CART_QUERY_KEY,
          cartInput
        ])
        if (!previous) return { previous }
        const next = previous.filter(ci => ci.id !== input.cartItemId)
        queryClient.setQueryData([CART_QUERY_KEY, cartInput], next)
        return { previous }
      },
      onError: (err, _input, ctx) => {
        haptics.error()
        const previous = (ctx as { previous?: CartItem[] } | undefined)
          ?.previous
        if (previous) {
          queryClient.setQueryData([CART_QUERY_KEY, cartInput], previous)
        }
        toastErrorMessage(err.message)
      },
      onSettled: () => {
        invalidateCartDebounced(350)
      }
    })

  const [cartOpen, setCartOpen] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)
  const [successOrder, setSuccessOrder] = useState<{
    id: string
    orderNumber: string
  } | null>(null)

  const { data: recentOrders } = useSafeActionQuery(
    RECENT_ORDERS_QUERY_KEY,
    getRecentGuestOrdersAction,
    { restaurantId: data.restaurant.id, tableId: data.table.id },
    {
      enabled: enableCart,
      refetchInterval: 10000,
      refetchOnWindowFocus: true
    }
  )

  const typedRecentOrders = useMemo(
    () => (recentOrders || []) as RecentGuestOrder[],
    [recentOrders]
  )

  const [customizeItemId, setCustomizeItemId] = useState<string | null>(null)

  const [screen, setScreen] = useState<MenuScreen>('menu')

  const showOrdersNav = enableCart
  const activeScreen: MenuScreen = showOrdersNav ? screen : 'menu'

  const activeCategory =
    data.menuItems.find(c => c.id === activeCategoryId) || data.menuItems[0]

  const searchNorm = normalize(search)
  const searchedGroups = useMemo(() => {
    if (!searchNorm)
      return [] as { category: MenuCategory; items: MenuItem[] }[]

    return groupByCategory(data.menuItems, item => {
      if (filterCount > 0 && !selectedTypes.has(item.type)) return false
      const name = normalize(item.name)
      const desc = normalize(item.description || '')
      return name.includes(searchNorm) || desc.includes(searchNorm)
    })
  }, [data.menuItems, searchNorm, selectedTypes, filterCount])

  const visibleItems: MenuItem[] = useMemo(() => {
    if (!activeCategory) return []
    if (filterCount === 0) return activeCategory.items
    return activeCategory.items.filter(item => selectedTypes.has(item.type))
  }, [activeCategory, selectedTypes, filterCount])

  const layoutHasCart = enableCart && cartTotals.itemCount > 0

  const hasCustomTheme = !!data.restaurant.theme

  return (
    <div
      className="bg-background text-foreground min-h-dvh overflow-x-hidden"
      {...(hasCustomTheme ? { 'data-theme': 'custom' } : {})}
    >
      {/* Main content header */}
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-3 py-2">
          <div className="min-w-0">
            <div className="font-heading truncate text-base font-medium">
              {data.restaurant.name}
            </div>
            <div className="text-muted-foreground truncate text-sm">
              {data.table.name}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {/* Desktop screen switcher */}
            {showOrdersNav ? (
              <div className="bg-muted hidden items-center gap-0.5 rounded-lg p-0.5 md:flex">
                <ScreenTab
                  active={activeScreen === 'menu'}
                  Icon={UtensilsCrossed}
                  label="Menu"
                  onClick={() => {
                    haptics.tap()
                    setScreen('menu')
                  }}
                />
                <ScreenTab
                  active={activeScreen === 'orders'}
                  Icon={ReceiptText}
                  label="Orders"
                  count={typedRecentOrders.length}
                  onClick={() => {
                    haptics.tap()
                    setScreen('orders')
                  }}
                />
              </div>
            ) : null}

            {enableCart ? (
              <Button
                type="button"
                variant="outline"
                className="shrink-0"
                onClick={() => {
                  haptics.tap()
                  setCartOpen(true)
                }}
              >
                <ShoppingBasket className="mr-2" />
                Cart
                {cartTotals.itemCount > 0 ? (
                  <span className="text-muted-foreground ml-2 text-sm">
                    {cartTotals.itemCount}
                  </span>
                ) : null}
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <div
        className={cn(
          'mx-auto w-full max-w-6xl px-3',
          activeScreen === 'menu' ? 'block' : 'hidden'
        )}
      >
        <div className="grid gap-4 py-3 md:grid-cols-[220px_1fr]">
          {/* Sidebar (md+) */}
          <aside className="hidden md:block">
            <div className="sticky top-3 space-y-3">
              <div className="flex items-center gap-2">
                <InputGroup aria-label="Search menu items" className="flex-1">
                  <InputGroupAddon>
                    <Search />
                  </InputGroupAddon>
                  <InputGroupInput
                    placeholder="Search item"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                  />
                </InputGroup>
                <FilterDropdown
                  selectedTypes={selectedTypes}
                  onChange={setSelectedTypes}
                  haptics={haptics}
                />
              </div>

              <nav aria-label="Categories" className="space-y-1">
                {data.menuItems.map(cat => {
                  const selected = cat.id === activeCategoryId
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      className={cn(
                        'ring-offset-background focus-visible:ring-ring flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none',
                        selected
                          ? 'bg-muted text-foreground'
                          : 'hover:bg-muted/60 text-muted-foreground hover:text-foreground'
                      )}
                      onClick={() => {
                        haptics.tap()
                        setActiveCategoryId(cat.id)
                        setSearch('')
                      }}
                      aria-current={selected ? 'page' : undefined}
                    >
                      {cat.imageUrl ? (
                        <span className="ring-border relative size-9 overflow-hidden rounded-full ring-1">
                          <Image
                            src={cat.imageUrl}
                            alt={cat.name}
                            fill
                            sizes="36px"
                            className="object-cover"
                          />
                        </span>
                      ) : (
                        <span className="bg-muted text-muted-foreground ring-border flex size-9 items-center justify-center rounded-full ring-1">
                          <span className="text-xs font-medium">
                            {cat.name.slice(0, 1).toUpperCase()}
                          </span>
                        </span>
                      )}
                      <span className="min-w-0 flex-1 truncate">
                        {cat.name}
                      </span>
                    </button>
                  )
                })}
              </nav>
            </div>
          </aside>

          {/* Main */}
          <main
            className={cn(
              'min-w-0',
              layoutHasCart
                ? showOrdersNav
                  ? 'pb-44 md:pb-24'
                  : 'pb-24'
                : showOrdersNav
                  ? 'pb-24 md:pb-8'
                  : 'pb-8'
            )}
          >
            {/* Mobile search + category tabs */}
            <div className="space-y-3 md:hidden">
              <div className="flex items-center gap-2">
                <InputGroup aria-label="Search menu items" className="flex-1">
                  <InputGroupAddon>
                    <Search />
                  </InputGroupAddon>
                  <InputGroupInput
                    placeholder="Search item"
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                  />
                </InputGroup>
                <FilterButton
                  count={filterCount}
                  onClick={() => {
                    haptics.tap()
                    setFilterOpen(true)
                  }}
                />
              </div>

              <div
                className="no-scrollbar w-full touch-pan-x overflow-x-auto py-2"
                role="tablist"
                aria-label="Categories"
              >
                <div className="flex w-max flex-nowrap gap-4 pb-1">
                  {data.menuItems.map(cat => {
                    const selected = cat.id === activeCategoryId
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        className={cn(
                          'ring-offset-background focus-visible:ring-ring group relative flex shrink-0 flex-col items-center gap-1.5 px-1 pb-1.5 text-left focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none'
                        )}
                        onClick={() => {
                          haptics.tap()
                          setActiveCategoryId(cat.id)
                          setSearch('')
                        }}
                      >
                        <span className="relative" aria-hidden="true">
                          <span
                            className={cn(
                              'ring-border bg-muted relative flex size-16 items-center justify-center rounded-full ring-1',
                              selected ? 'ring-foreground/20 ring-2' : ''
                            )}
                          >
                            <span className="relative size-full overflow-hidden rounded-full">
                              {cat.imageUrl ? (
                                <Image
                                  src={cat.imageUrl}
                                  alt={cat.name}
                                  fill
                                  sizes="64px"
                                  className="object-cover"
                                />
                              ) : (
                                <span className="text-muted-foreground absolute inset-0 flex items-center justify-center text-sm font-medium">
                                  {cat.name.slice(0, 1).toUpperCase()}
                                </span>
                              )}
                            </span>
                          </span>

                          {selected ? (
                            <span className="bg-primary text-primary-foreground ring-background absolute -top-1 -right-1 inline-flex size-5 items-center justify-center rounded-full shadow-sm ring-2">
                              <Check className="size-3" />
                            </span>
                          ) : null}
                        </span>

                        <span
                          className={cn(
                            'max-w-26 truncate text-sm',
                            selected
                              ? 'text-foreground font-medium'
                              : 'text-muted-foreground group-hover:text-foreground'
                          )}
                        >
                          {cat.name}
                        </span>

                        <span
                          className={cn(
                            'h-0.5 w-9 rounded-full bg-transparent',
                            selected ? 'bg-foreground' : ''
                          )}
                          aria-hidden="true"
                        />
                      </button>
                    )
                  })}
                </div>
              </div>
            </div>

            <div className="mt-4">
              {searchNorm ? (
                <div className="space-y-6">
                  <div>
                    <div className="font-heading text-lg font-medium">
                      Search results
                    </div>
                    <div className="text-muted-foreground text-sm">
                      {searchedGroups.reduce(
                        (acc, g) => acc + g.items.length,
                        0
                      )}{' '}
                      items
                    </div>
                  </div>

                  {searchedGroups.length === 0 ? (
                    <div className="text-muted-foreground text-sm">
                      No items match your search.
                    </div>
                  ) : null}

                  {searchedGroups.map(group => (
                    <section key={group.category.id} className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <h2 className="font-heading text-lg font-medium">
                          {group.category.name}
                        </h2>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            haptics.tap()
                            setActiveCategoryId(group.category.id)
                            setSearch('')
                          }}
                        >
                          View category
                        </Button>
                      </div>

                      <div className="grid gap-3 lg:grid-cols-2">
                        {group.items.map(item => (
                          <MenuItemCard
                            key={item.id}
                            currencyCode={data.restaurant.currencyCode}
                            enableCart={enableCart}
                            item={item}
                            simpleCartItem={simpleCartItemByMenuItemId.get(
                              item.id
                            )}
                            cartBusy={
                              addPending || updatePending || removePending
                            }
                            onAddSimple={() => {
                              if (!enableCart) return
                              haptics.nudge()
                              const existing = simpleCartItemByMenuItemId.get(
                                item.id
                              )
                              if (existing) {
                                mutateUpdateQty({
                                  ...cartInput,
                                  cartItemId: existing.id,
                                  quantity: clampQuantity(existing.quantity + 1)
                                })
                              } else {
                                mutateAddToCart({
                                  ...cartInput,
                                  itemId: item.id,
                                  quantity: 1,
                                  addOnIds: null
                                })
                              }
                            }}
                            onRemoveSimple={() => {
                              const existing = simpleCartItemByMenuItemId.get(
                                item.id
                              )
                              if (!existing) return
                              if (existing.id.startsWith('optimistic-')) return
                              haptics.tap()
                              mutateUpdateQty({
                                ...cartInput,
                                cartItemId: existing.id,
                                quantity: clampQuantity(existing.quantity - 1)
                              })
                            }}
                            onCustomize={() => {
                              haptics.tap()
                              setCustomizeItemId(item.id)
                            }}
                          />
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              ) : (
                <div className="space-y-3">
                  <div>
                    <h1 className="font-heading text-2xl font-medium">
                      {activeCategory?.name ?? 'Menu'}
                    </h1>
                    {activeCategory?.description ? (
                      <p className="text-muted-foreground mt-1 text-sm">
                        {activeCategory.description}
                      </p>
                    ) : null}
                  </div>

                  {visibleItems.length === 0 ? (
                    <div className="text-muted-foreground py-8 text-center text-sm">
                      No items match the selected filters.
                    </div>
                  ) : (
                    <div className="grid gap-4 lg:grid-cols-2">
                      {visibleItems.map(item => (
                        <MenuItemCard
                          key={item.id}
                          currencyCode={data.restaurant.currencyCode}
                          enableCart={enableCart}
                          item={item}
                          simpleCartItem={simpleCartItemByMenuItemId.get(
                            item.id
                          )}
                          cartBusy={
                            addPending || updatePending || removePending
                          }
                          onAddSimple={() => {
                            if (!enableCart) return
                            haptics.nudge()
                            const existing = simpleCartItemByMenuItemId.get(
                              item.id
                            )
                            if (existing) {
                              mutateUpdateQty({
                                ...cartInput,
                                cartItemId: existing.id,
                                quantity: clampQuantity(existing.quantity + 1)
                              })
                            } else {
                              mutateAddToCart({
                                ...cartInput,
                                itemId: item.id,
                                quantity: 1,
                                addOnIds: null
                              })
                            }
                          }}
                          onRemoveSimple={() => {
                            const existing = simpleCartItemByMenuItemId.get(
                              item.id
                            )
                            if (!existing) return
                            if (existing.id.startsWith('optimistic-')) return
                            haptics.tap()
                            mutateUpdateQty({
                              ...cartInput,
                              cartItemId: existing.id,
                              quantity: clampQuantity(existing.quantity - 1)
                            })
                          }}
                          onCustomize={() => {
                            haptics.tap()
                            setCustomizeItemId(item.id)
                          }}
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </main>
        </div>
      </div>

      {/* Orders screen */}
      {showOrdersNav && activeScreen === 'orders' ? (
        <OrdersScreen
          orders={typedRecentOrders}
          currencyCode={data.restaurant.currencyCode}
          hasCart={layoutHasCart}
        />
      ) : null}

      {/* Cart bottom bar */}
      {layoutHasCart ? (
        <div
          className={cn(
            'fixed inset-x-0 z-40',
            showOrdersNav ? 'bottom-16 md:bottom-0' : 'bottom-0'
          )}
        >
          <div className="mx-auto w-full max-w-6xl px-3 pb-3">
            <div className="bg-card text-card-foreground ring-foreground/10 flex items-center justify-between gap-2 rounded-xl p-2.5 shadow-lg ring-1">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium">
                  {cartTotals.itemCount} item
                  {cartTotals.itemCount === 1 ? '' : 's'} in cart
                </div>
                <div className="text-muted-foreground text-sm">
                  Subtotal{' '}
                  {money(data.restaurant.currencyCode, cartTotals.subtotal)}
                </div>
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    haptics.tap()
                    setCartOpen(true)
                  }}
                >
                  View Cart
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => {
                    haptics.nudge()
                    setCheckoutOpen(true)
                  }}
                  className="px-6"
                >
                  Place Order
                </Button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Add-on dialog */}
      <AddOnDialog
        open={!!customizeItemId}
        onOpenChange={open => {
          if (!open) setCustomizeItemId(null)
        }}
        currencyCode={data.restaurant.currencyCode}
        enableCart={enableCart}
        haptics={haptics}
        item={
          customizeItemId ? menuItemById.get(customizeItemId) || null : null
        }
        busy={addPending}
        onAdd={(itemId, quantity, addOnIds) => {
          if (!enableCart) return
          mutateAddToCart({
            ...cartInput,
            itemId,
            quantity,
            addOnIds
          })
          setCustomizeItemId(null)
        }}
      />

      {/* Cart sheet */}
      <CartSheet
        open={cartOpen}
        onOpenChange={setCartOpen}
        currencyCode={data.restaurant.currencyCode}
        tableName={data.table.name}
        haptics={haptics}
        items={typedCartItems}
        busy={addPending || updatePending || removePending || cartPending}
        onIncrement={cartItem => {
          if (cartItem.id.startsWith('optimistic-')) return
          mutateUpdateQty({
            ...cartInput,
            cartItemId: cartItem.id,
            quantity: clampQuantity(cartItem.quantity + 1)
          })
        }}
        onDecrement={cartItem => {
          if (cartItem.id.startsWith('optimistic-')) return
          mutateUpdateQty({
            ...cartInput,
            cartItemId: cartItem.id,
            quantity: clampQuantity(cartItem.quantity - 1)
          })
        }}
        onRemove={cartItem => {
          if (cartItem.id.startsWith('optimistic-')) return
          mutateRemove({ ...cartInput, cartItemId: cartItem.id })
        }}
        onCheckout={() => {
          setCartOpen(false)
          setCheckoutOpen(true)
        }}
      />

      <CheckoutDialog
        guestInfo={data.guestInfo}
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        restaurantId={data.restaurant.id}
        tableId={data.table.id}
        haptics={haptics}
        onSuccess={order => {
          setCheckoutOpen(false)
          setSuccessOrder(order)

          queryClient.invalidateQueries({
            queryKey: [CART_QUERY_KEY, cartInput]
          })
          queryClient.invalidateQueries({
            queryKey: [
              RECENT_ORDERS_QUERY_KEY,
              { restaurantId: data.restaurant.id, tableId: data.table.id }
            ]
          })
        }}
      />

      <SuccessDialog
        order={successOrder}
        haptics={haptics}
        onOpenChange={() => setSuccessOrder(null)}
      />

      <FilterSheet
        open={filterOpen}
        onOpenChange={setFilterOpen}
        selectedTypes={selectedTypes}
        onChange={setSelectedTypes}
        haptics={haptics}
      />

      {/* Mobile bottom navigation */}
      {showOrdersNav ? (
        <nav className="bg-background/95 supports-backdrop-filter:bg-background/75 fixed inset-x-0 bottom-0 z-50 border-t backdrop-blur md:hidden">
          <div className="mx-auto flex w-full max-w-6xl">
            <BottomNavItem
              active={activeScreen === 'menu'}
              Icon={UtensilsCrossed}
              label="Menu"
              onClick={() => {
                haptics.tap()
                setScreen('menu')
              }}
            />
            <BottomNavItem
              active={activeScreen === 'orders'}
              Icon={ReceiptText}
              label="Orders"
              count={typedRecentOrders.length}
              onClick={() => {
                haptics.tap()
                setScreen('orders')
              }}
            />
          </div>
        </nav>
      ) : null}
    </div>
  )
}

function ScreenTab({
  active,
  Icon,
  label,
  count,
  onClick
}: {
  active: boolean
  Icon: typeof UtensilsCrossed
  label: string
  count?: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
        active
          ? 'bg-background text-foreground shadow-sm'
          : 'text-muted-foreground hover:text-foreground'
      )}
    >
      <Icon className="size-4" />
      {label}
      {count ? (
        <span
          className={cn(
            'inline-flex min-w-4.5 items-center justify-center rounded-full px-1 text-[10px] font-semibold',
            active
              ? 'bg-primary text-primary-foreground'
              : 'bg-muted-foreground/15 text-muted-foreground'
          )}
        >
          {count}
        </span>
      ) : null}
    </button>
  )
}

function BottomNavItem({
  active,
  Icon,
  label,
  count,
  onClick
}: {
  active: boolean
  Icon: typeof UtensilsCrossed
  label: string
  count?: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'relative flex h-16 flex-1 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors',
        active ? 'text-foreground' : 'text-muted-foreground'
      )}
    >
      <span className="relative">
        <Icon className="size-5" />
        {count ? (
          <span className="bg-primary text-primary-foreground ring-background absolute -top-1.5 -right-2 inline-flex min-w-4 items-center justify-center rounded-full px-1 text-[10px] font-semibold ring-2">
            {count}
          </span>
        ) : null}
      </span>
      {label}
    </button>
  )
}

function OrdersScreen({
  orders,
  currencyCode,
  hasCart
}: {
  orders: RecentGuestOrder[]
  currencyCode: string
  hasCart: boolean
}) {
  return (
    <div
      className={cn(
        'mx-auto w-full max-w-6xl px-3 pt-3 md:pb-12',
        hasCart ? 'pb-44' : 'pb-24'
      )}
    >
      <div className="pb-1">
        <h1 className="font-heading text-2xl font-medium">Your orders</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Track the status of orders placed at this table.
        </p>
      </div>

      {orders.length === 0 ? (
        <div className="text-muted-foreground mt-6 rounded-xl border border-dashed py-16 text-center">
          <ReceiptText className="mx-auto mb-3 size-8 opacity-50" />
          <p className="text-foreground text-sm font-medium">No orders yet</p>
          <p className="mt-0.5 text-xs">
            Orders you place will show up here with live status.
          </p>
        </div>
      ) : (
        <div className="mt-4 space-y-3">
          {orders.map(order => {
            const status = getOrderStatusConfig(order.status)
            const placedAt = new Date(order.createdAt)
            const isLive = ['pending', 'preparing'].includes(order.status)
            return (
              <div
                key={order.id}
                className="bg-card text-card-foreground rounded-xl border p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-heading text-base font-medium">
                      Order #{order.orderNumber}
                    </p>
                    <p className="text-muted-foreground text-xs">
                      {placedAt.toLocaleString([], {
                        day: 'numeric',
                        month: 'short',
                        hour: 'numeric',
                        minute: '2-digit'
                      })}
                    </p>
                  </div>
                  <span
                    className={cn(
                      'inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium',
                      status.className
                    )}
                  >
                    <status.Icon
                      className={cn('size-3.5', isLive && 'animate-pulse')}
                    />
                    {status.label}
                  </span>
                </div>

                {order.items.length > 0 ? (
                  <ul className="mt-3 space-y-1.5 border-t pt-3">
                    {order.items.map((item, index) => (
                      <li
                        key={index}
                        className="flex items-baseline gap-2 text-sm"
                      >
                        <span className="text-muted-foreground w-8 shrink-0 font-medium tabular-nums">
                          {item.quantity}×
                        </span>
                        <span className="min-w-0 flex-1 truncate">
                          {item.itemName}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="mt-3 flex items-center justify-between border-t pt-3 text-sm">
                  <span className="text-muted-foreground">Total</span>
                  <span className="font-semibold">
                    {money(currencyCode, Number(order.total))}
                  </span>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function FilterButton({
  count,
  onClick
}: {
  count: number
  onClick: () => void
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      className="relative shrink-0"
      onClick={onClick}
      aria-label={count > 0 ? `Filters (${count} active)` : 'Filters'}
    >
      <SlidersHorizontal />
      {count > 0 ? (
        <span className="bg-primary text-primary-foreground ring-background absolute -top-1 -right-1 inline-flex size-4 items-center justify-center rounded-full text-[10px] font-semibold ring-2">
          {count}
        </span>
      ) : null}
    </Button>
  )
}

const FILTER_TYPES: MenuItem['type'][] = ['veg', 'non_veg', 'egg', 'vegan']

function FilterDropdown({
  selectedTypes,
  onChange,
  haptics
}: {
  selectedTypes: Set<MenuItem['type']>
  onChange: (next: Set<MenuItem['type']>) => void
  haptics: Haptics
}) {
  const count = selectedTypes.size

  const toggle = (t: MenuItem['type']) => {
    const next = new Set(selectedTypes)
    if (next.has(t)) next.delete(t)
    else next.add(t)
    onChange(next)
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="relative shrink-0"
          onClick={() => haptics.tap()}
          aria-label={count > 0 ? `Filters (${count} active)` : 'Filters'}
        >
          <SlidersHorizontal />
          {count > 0 ? (
            <span className="bg-primary text-primary-foreground ring-background absolute -top-1 -right-1 inline-flex size-4 items-center justify-center rounded-full text-[10px] font-semibold ring-2">
              {count}
            </span>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex items-center justify-between gap-2">
          <span>Dietary filters</span>
          {count > 0 ? (
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground text-xs font-medium"
              onClick={e => {
                e.preventDefault()
                haptics.tap()
                onChange(new Set())
              }}
            >
              Clear
            </button>
          ) : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {FILTER_TYPES.map(t => {
          const meta = getTypeMeta(t)
          const checked = selectedTypes.has(t)
          return (
            <DropdownMenuCheckboxItem
              key={t}
              checked={checked}
              onCheckedChange={() => {
                haptics.tap()
                toggle(t)
              }}
              onSelect={e => e.preventDefault()}
            >
              <span
                className={cn(
                  'bg-background inline-flex size-5 shrink-0 items-center justify-center rounded-sm border',
                  meta.markerBorderClassName
                )}
                aria-hidden="true"
              >
                <span
                  className={cn('size-2 rounded-full', meta.markerDotClassName)}
                />
              </span>
              <span>{meta.label}</span>
            </DropdownMenuCheckboxItem>
          )
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function FilterSheet({
  open,
  onOpenChange,
  selectedTypes,
  onChange,
  haptics
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedTypes: Set<MenuItem['type']>
  onChange: (next: Set<MenuItem['type']>) => void
  haptics: Haptics
}) {
  const toggle = (t: MenuItem['type']) => {
    const next = new Set(selectedTypes)
    if (next.has(t)) next.delete(t)
    else next.add(t)
    onChange(next)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom">
        <SheetHeader>
          <SheetTitle>Filters</SheetTitle>
          <SheetDescription>Filter menu items by dietary type</SheetDescription>
        </SheetHeader>

        <div className="space-y-2 px-4">
          {FILTER_TYPES.map(t => {
            const meta = getTypeMeta(t)
            const checked = selectedTypes.has(t)
            return (
              <button
                key={t}
                type="button"
                onClick={() => {
                  haptics.tap()
                  toggle(t)
                }}
                className={cn(
                  'border-input flex w-full items-center gap-3 rounded-lg border p-3 text-left text-sm transition-colors',
                  checked
                    ? 'bg-muted/50 border-foreground/20'
                    : 'hover:bg-muted/40'
                )}
                aria-pressed={checked}
              >
                <span
                  className={cn(
                    'bg-background inline-flex size-6 shrink-0 items-center justify-center rounded-sm border',
                    meta.markerBorderClassName
                  )}
                  aria-hidden="true"
                >
                  <span
                    className={cn(
                      'size-2.5 rounded-full',
                      meta.markerDotClassName
                    )}
                  />
                </span>
                <span className="flex-1 font-medium">{meta.label}</span>
                <span
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center rounded-full border',
                    checked
                      ? 'bg-primary text-primary-foreground border-primary'
                      : 'border-input'
                  )}
                  aria-hidden="true"
                >
                  {checked ? <Check className="size-3.5" /> : null}
                </span>
              </button>
            )
          })}
        </div>

        <SheetFooter>
          <div className="flex w-full gap-2">
            <Button
              type="button"
              variant="outline"
              className="flex-1"
              onClick={() => {
                haptics.tap()
                onChange(new Set())
              }}
              disabled={selectedTypes.size === 0}
            >
              Clear all
            </Button>
            <Button
              type="button"
              className="flex-1"
              onClick={() => {
                haptics.tap()
                onOpenChange(false)
              }}
            >
              Apply
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

function MenuItemCard({
  item,
  currencyCode,
  enableCart,
  simpleCartItem,
  cartBusy,
  onAddSimple,
  onRemoveSimple,
  onCustomize
}: {
  item: MenuItem
  currencyCode: string
  enableCart: boolean
  simpleCartItem?: CartItem
  cartBusy: boolean
  onAddSimple: () => void
  onRemoveSimple: () => void
  onCustomize: () => void
}) {
  const itemImage = item.images?.[0]
  const hasImage = !!itemImage?.url
  const isCustomizable = (item.addOnGroups?.length || 0) > 0
  const typeMeta = getTypeMeta(item.type)
  const quantity = simpleCartItem?.quantity || 0

  return (
    <Card size="sm" className="gap-0 py-0">
      <div className="flex items-start gap-3 p-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-3">
            <span
              className={cn(
                'bg-background mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-sm border',
                typeMeta.markerBorderClassName
              )}
              aria-hidden="true"
            >
              <span
                className={cn(
                  'size-2.5 rounded-full',
                  typeMeta.markerDotClassName
                )}
              />
            </span>
            <span className="sr-only">{typeMeta.label}</span>
            <div className="min-w-0 flex-1">
              <div className="font-heading truncate text-base leading-tight font-medium">
                {item.name}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="text-sm font-medium">
                  {money(currencyCode, Number(item.price))}
                </div>
                {item.compareAtPrice ? (
                  <div className="text-muted-foreground text-xs line-through">
                    {money(currencyCode, Number(item.compareAtPrice))}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {item.description ? (
            <div className="text-muted-foreground mt-2 line-clamp-2 text-sm">
              {item.description}
            </div>
          ) : null}

          {!item.isAvailable ? (
            <div className="text-muted-foreground mt-2 text-sm">
              Unavailable
            </div>
          ) : null}
        </div>

        <div className="shrink-0">
          <div className="relative size-24">
            {hasImage ? (
              <div className="ring-border relative size-24 overflow-hidden rounded-full ring-1">
                <Image
                  src={itemImage!.url!}
                  alt={itemImage!.altText || item.name}
                  fill
                  sizes="96px"
                  className="object-cover"
                />
              </div>
            ) : null}

            {enableCart ? (
              <div
                className={cn(
                  hasImage
                    ? 'absolute -bottom-2 left-1/2 -translate-x-1/2'
                    : 'absolute inset-0 flex items-center justify-center'
                )}
              >
                {isCustomizable ? (
                  <Button
                    type="button"
                    variant="outline"
                    size={hasImage ? 'sm' : 'icon'}
                    className="rounded-full shadow-sm"
                    onClick={onCustomize}
                    disabled={!item.isAvailable || cartBusy}
                    aria-label={hasImage ? undefined : 'Add item'}
                  >
                    <Plus className={hasImage ? 'mr-1' : undefined} />
                    {hasImage ? 'Add' : null}
                  </Button>
                ) : quantity > 0 ? (
                  <div className="border-input bg-background flex items-center justify-between rounded-full border p-1 shadow-sm">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      className="rounded-full"
                      onClick={onRemoveSimple}
                      disabled={
                        cartBusy ||
                        !!simpleCartItem?.id.startsWith('optimistic-')
                      }
                      aria-label="Decrease quantity"
                    >
                      <Minus />
                    </Button>
                    <div className="min-w-7 px-1 text-center text-sm font-medium">
                      {quantity}
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-xs"
                      className="rounded-full"
                      onClick={onAddSimple}
                      disabled={cartBusy || quantity >= MAX_CART_ITEM_QUANTITY}
                      aria-label="Increase quantity"
                    >
                      <Plus />
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    size={hasImage ? 'sm' : 'icon'}
                    className="rounded-full shadow-sm"
                    onClick={onAddSimple}
                    disabled={!item.isAvailable || cartBusy}
                    aria-label={hasImage ? undefined : 'Add item'}
                  >
                    <Plus className={hasImage ? 'mr-1' : undefined} />
                    {hasImage ? 'Add' : null}
                  </Button>
                )}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </Card>
  )
}

function AddOnDialog({
  open,
  onOpenChange,
  item,
  currencyCode,
  enableCart,
  haptics,
  busy,
  onAdd
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  item: MenuItem | null
  currencyCode: string
  enableCart: boolean
  haptics: Haptics
  busy: boolean
  onAdd: (itemId: string, quantity: number, addOnIds: string[] | null) => void
}) {
  const groups = useMemo(() => item?.addOnGroups || [], [item])

  const [selected, setSelected] = useState<Record<string, Set<string>>>({})
  const [quantity, setQuantity] = useState(1)

  useEffect(() => {
    if (!open) return
    const next: Record<string, Set<string>> = {}
    for (const g of groups) next[g.id] = new Set()
    setSelected(next)
    setQuantity(1)
  }, [groups, open, item?.id])

  const allSelectedIds = useMemo(() => {
    const ids: string[] = []
    for (const set of Object.values(selected)) {
      ids.push(...Array.from(set))
    }
    return ids
  }, [selected])

  const addOnPrice = useMemo(() => {
    if (!item) return 0
    const addOnById = new Map(
      groups.flatMap(g => g.addOns.map(a => [a.id, Number(a.price)] as const))
    )
    return allSelectedIds.reduce((acc, id) => acc + (addOnById.get(id) || 0), 0)
  }, [groups, item, allSelectedIds])

  const validation = (() => {
    if (!item) return { valid: false as const, message: 'No item selected' }

    for (const group of groups) {
      const chosen = selected[group.id]?.size || 0
      const min = group.minSelections || 0
      const max = group.maxSelections ?? Infinity

      if (group.isRequired && chosen === 0) {
        return {
          valid: false as const,
          message: `Select options for “${group.name}”.`
        }
      }
      if (min && chosen < min) {
        return {
          valid: false as const,
          message: `Pick at least ${min} option${min === 1 ? '' : 's'} for “${group.name}”.`
        }
      }
      if (chosen > max) {
        return {
          valid: false as const,
          message: `Pick up to ${max} option${max === 1 ? '' : 's'} for “${group.name}”.`
        }
      }
    }

    return { valid: true as const, message: '' }
  })()

  const total = item ? (Number(item.price) + addOnPrice) * quantity : 0

  if (!item) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Customize item</DialogTitle>
            <DialogDescription>Item not found.</DialogDescription>
          </DialogHeader>
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-hidden p-0">
        <div className="p-6 pb-0">
          <DialogHeader>
            <DialogTitle>
              <span className="truncate">{item.name}</span>
            </DialogTitle>
            <DialogDescription>
              {money(currencyCode, Number(item.price))}
              {addOnPrice ? (
                <span className="text-muted-foreground">
                  {' '}
                  + {money(currencyCode, addOnPrice)}
                </span>
              ) : null}
            </DialogDescription>
          </DialogHeader>
        </div>

        <div className="px-6">
          <Separator className="my-4" />
        </div>

        <div className="max-h-[55dvh] overflow-auto px-6">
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
                                  {money(currencyCode, Number(addOn.price))}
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

        {enableCart ? (
          <div className="p-6 pt-4">
            <DialogFooter className="sm:items-center">
              <div className="border-input bg-background flex items-center justify-between gap-2 rounded-md border p-1 sm:mr-auto">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => {
                    haptics.tap()
                    setQuantity(q => Math.max(1, clampQuantity(q - 1)))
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
                    setQuantity(q => Math.max(1, clampQuantity(q + 1)))
                  }}
                  disabled={quantity >= MAX_CART_ITEM_QUANTITY}
                  aria-label="Increase quantity"
                >
                  <Plus />
                </Button>
              </div>

              <Button
                type="button"
                onClick={() => {
                  if (!validation.valid) {
                    haptics.error()
                    return
                  }
                  haptics.nudge()
                  onAdd(
                    item.id,
                    quantity,
                    allSelectedIds.length ? allSelectedIds : null
                  )
                }}
                disabled={busy || !validation.valid}
                className="w-full sm:w-auto"
              >
                Add to cart · {money(currencyCode, total)}
              </Button>
            </DialogFooter>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function CartSheet({
  open,
  onOpenChange,
  currencyCode,
  tableName,
  haptics,
  items,
  busy,
  onIncrement,
  onDecrement,
  onRemove,
  onCheckout
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  currencyCode: string
  tableName: string
  haptics: Haptics
  items: CartItem[]
  busy: boolean
  onIncrement: (item: CartItem) => void
  onDecrement: (item: CartItem) => void
  onRemove: (item: CartItem) => void
  onCheckout: () => void
}) {
  const usableItems = items.filter(i => !i.error && i.quantity > 0)
  const subtotal = usableItems.reduce(
    (acc, i) => acc + (i.price + sumAddOns(i.addOns)) * i.quantity,
    0
  )

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right">
        <SheetHeader>
          <SheetTitle>Your cart</SheetTitle>
          <SheetDescription>{tableName}</SheetDescription>
        </SheetHeader>

        <div className="flex-1 overflow-auto px-3">
          {usableItems.length === 0 ? (
            <div className="text-muted-foreground py-8 text-center text-sm">
              Your cart is empty.
            </div>
          ) : (
            <div className="space-y-2 pb-3">
              {usableItems.map(ci => {
                const lineUnit = ci.price + sumAddOns(ci.addOns)
                const lineTotal = lineUnit * ci.quantity
                const optimistic = ci.id.startsWith('optimistic-')

                return (
                  <div
                    key={ci.id}
                    className="border-input bg-card flex items-start gap-2 rounded-xl border p-2.5"
                  >
                    {ci.imageUrl ? (
                      <div className="ring-border relative size-12 shrink-0 overflow-hidden rounded-lg ring-1">
                        <Image
                          src={ci.imageUrl}
                          alt={ci.imageAltText || ci.name}
                          fill
                          sizes="48px"
                          className="object-cover"
                        />
                      </div>
                    ) : (
                      <div className="bg-muted text-muted-foreground ring-border flex size-12 shrink-0 items-center justify-center rounded-lg ring-1">
                        <span className="text-xs font-medium">
                          {ci.name.slice(0, 1).toUpperCase()}
                        </span>
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium">
                            {ci.name}
                          </div>
                          {ci.addOns?.length ? (
                            <div className="text-muted-foreground mt-1 text-xs">
                              {ci.addOns.map(a => a.name).join(', ')}
                            </div>
                          ) : null}
                        </div>
                        <div className="shrink-0 text-sm font-medium">
                          {money(currencyCode, lineTotal)}
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-3">
                        <div className="border-input bg-background flex items-center gap-1 rounded-md border p-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => {
                              haptics.tap()
                              onDecrement(ci)
                            }}
                            disabled={busy || optimistic}
                            aria-label="Decrease quantity"
                          >
                            <Minus />
                          </Button>
                          <div className="min-w-8 text-center text-sm font-medium">
                            {ci.quantity}
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => {
                              haptics.nudge()
                              onIncrement(ci)
                            }}
                            disabled={
                              busy ||
                              optimistic ||
                              ci.quantity >= MAX_CART_ITEM_QUANTITY
                            }
                            aria-label="Increase quantity"
                          >
                            <Plus />
                          </Button>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            haptics.tap()
                            onRemove(ci)
                          }}
                          disabled={busy || optimistic}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        <SheetFooter>
          <div className="flex items-center justify-between text-sm">
            <div className="text-muted-foreground">Subtotal</div>
            <div className="font-medium">{money(currencyCode, subtotal)}</div>
          </div>
          <Button
            type="button"
            className="w-full"
            disabled={items.length === 0 || busy}
            onClick={() => {
              haptics.tap()
              onCheckout()
            }}
          >
            Checkout
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

const CheckoutDialog: FC<{
  guestInfo: MenuData['guestInfo']
  open: boolean
  onOpenChange: (open: boolean) => void
  restaurantId: string
  tableId: string
  haptics: Haptics
  onSuccess: (order: { id: string; orderNumber: string }) => void
}> = ({
  guestInfo,
  open,
  onOpenChange,
  restaurantId,
  tableId,
  haptics,
  onSuccess
}) => {
  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm<CheckoutInput>({
    resolver: zodResolver(checkoutSchema),
    defaultValues: {
      restaurantId,
      tableId,
      customerEmail: guestInfo.email || undefined,
      customerName: guestInfo.name || undefined,
      customerPhone: guestInfo.phone || undefined
    }
  })

  const { mutate, isPending } = useSafeActionMutation(createOrderAction, {
    onSuccess: data => {
      if (data?.id) {
        haptics.success()
        onSuccess(data)
      }
    },
    onError: err => {
      haptics.error()
      toastErrorMessage(err.message)
    }
  })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[95dvh] overflow-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Checkout</DialogTitle>
          <DialogDescription>
            Enter your details to place the order. You can pay at the counter
            after your meal.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(val => {
            haptics.nudge()
            mutate(val)
          })}
          className="space-y-4"
        >
          <Field>
            <FieldLabel>Name</FieldLabel>
            <FieldContent>
              <Input
                {...register('customerName')}
                placeholder="John Doe"
                autoComplete="name"
              />
              <FieldError errors={[errors.customerName]} />
            </FieldContent>
          </Field>

          <Field>
            <FieldLabel>Phone Number</FieldLabel>
            <FieldContent>
              <Input
                {...register('customerPhone')}
                placeholder="9876543210"
                type="tel"
                autoComplete="tel"
              />
              <FieldError errors={[errors.customerPhone]} />
            </FieldContent>
          </Field>

          <Field>
            <FieldLabel>Email (Optional)</FieldLabel>
            <FieldContent>
              <Input
                {...register('customerEmail')}
                placeholder="john@example.com"
                type="email"
                autoComplete="email"
              />
              <FieldError errors={[errors.customerEmail]} />
            </FieldContent>
          </Field>

          <Field>
            <FieldLabel>Special Notes (Optional)</FieldLabel>
            <FieldContent>
              <Input
                {...register('customerNotes')}
                placeholder="E.g. No spicy, extra cheese"
              />
              <FieldError errors={[errors.customerNotes]} />
            </FieldContent>
          </Field>

          <DialogFooter className="pt-2">
            <Button type="submit" className="w-full" disabled={isPending}>
              {isPending ? 'Placing Order...' : 'Confirm Order'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

const SuccessDialog: FC<{
  order: { id: string; orderNumber: string } | null
  haptics: Haptics
  onOpenChange: (open: boolean) => void
}> = ({ order, haptics, onOpenChange }) => {
  return (
    <Dialog open={!!order} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="bg-primary/10 mx-auto flex size-12 items-center justify-center rounded-full">
            <Check className="text-primary size-6" />
          </div>
          <DialogTitle className="text-center">Order Placed!</DialogTitle>
          <DialogDescription className="text-center text-balance">
            Your order has been received by the kitchen. Please relax while we
            prepare your meal.
          </DialogDescription>
        </DialogHeader>
        <div className="bg-muted/50 rounded-lg p-4 text-center">
          <div className="text-muted-foreground text-xs font-medium tracking-wider uppercase">
            Order Reference
          </div>
          <div className="mt-1 font-mono text-lg font-bold">
            {order?.orderNumber}
          </div>
        </div>
        <DialogFooter>
          <Button
            type="button"
            className="w-full"
            onClick={() => {
              haptics.tap()
              onOpenChange(false)
            }}
          >
            Back to Menu
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
