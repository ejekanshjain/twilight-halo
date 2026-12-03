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
  Sparkles,
  Star,
  Trash2,
  UtensilsCrossed
} from 'lucide-react'
import Image from 'next/image'
import { FC, useEffect, useMemo, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { useWebHaptics } from 'web-haptics/react'
import {
  addToCart,
  getCartItems,
  getCartTotalsAction,
  removeCartItem,
  updateCartItemQuantity
} from '~/app/(menu)/actions/cart'
import {
  createOrderAction,
  getRecentGuestOrdersAction
} from '~/app/(menu)/actions/order'
import {
  CheckoutInput,
  checkoutSchemaFor
} from '~/app/(menu)/actions/order.validation'
import { submitOrderReviewAction } from '~/app/(menu)/actions/review'
import { AddOnDialog } from '~/components/add-on-dialog'
import { PoweredByBrand } from '~/components/powered-by-brand'
import { Button } from '~/components/ui/button'
import { Card } from '~/components/ui/card'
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle
} from '~/components/ui/sheet'
import { Textarea } from '~/components/ui/textarea'
import { chargeLabel, chargeNotice } from '~/lib/charges-domain'
import { cn } from '~/lib/cn'
import { MAX_ORDER_ITEM_QUANTITY } from '~/lib/constants'
import { formatCurrency } from '~/lib/format-currency'
import { formatDate } from '~/lib/format-date'
import type { GuestFieldMode } from '~/lib/guest-details'
import { money as toDecimal } from '~/lib/money'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import { toastActionError, toastSuccessMessage } from '~/lib/toast-message'
import { MenuData } from './types'

type CartItem = {
  id: string
  itemId: string
  name: string
  quantity: number
  price: string
  compareAtPrice?: string | null
  imageUrl?: string | null
  imageAltText?: string | null
  addOns?: {
    id: string
    addOnId: string
    name: string
    price: string
    groupId: string
  }[]
  error: boolean
}

type MenuItem = MenuData['menuItems'][number]['items'][number]
type MenuCategory = MenuData['menuItems'][number]
type CartInput = { restaurantId: string; tableCode: string }
type RecentGuestOrder = {
  id: string
  orderNumber: string
  status: 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'
  createdAt: Date | string
  total: string
  items: { itemName: string; quantity: number }[]
  charges: {
    name: string
    type: 'percentage' | 'flat'
    value: string
    amount: string
  }[]
  review: { rating: number; comment: string | null } | null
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
const CART_TOTALS_QUERY_KEY = 'menu-cart-totals'

type CartPreview = NonNullable<
  Awaited<ReturnType<typeof getCartTotalsAction>>
>['data']
const RECENT_ORDERS_QUERY_KEY = 'menu-recent-guest-orders'

const VEG_TYPES = new Set<MenuItem['type']>(['veg', 'vegan'])

function money(currencyCode: string, amount: number | string) {
  return formatCurrency(currencyCode, amount)
}

function clampQuantity(value: number) {
  return Math.max(0, Math.min(MAX_ORDER_ITEM_QUANTITY, value))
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

/** Base price plus selected add-ons, exact. Mirrors the server's unit price. */
function lineUnitPrice(item: Pick<CartItem, 'price' | 'addOns'>) {
  return (item.addOns ?? []).reduce(
    (acc, addOn) => acc.add(toDecimal(addOn.price)),
    toDecimal(item.price)
  )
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
    () => ({ restaurantId: data.restaurant.id, tableCode: data.table.code }),
    [data.restaurant.id, data.table.code]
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

  const [showSplash, setShowSplash] = useState(true)

  const [activeCategoryId, setActiveCategoryId] = useState(
    data.menuItems[0]?.id
  )
  const [search, setSearch] = useState('')
  const [filterOpen, setFilterOpen] = useState(false)
  const [vegOnly, setVegOnly] = useState(false)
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
    const subtotal = items
      .reduce(
        (acc, i) => acc.add(lineUnitPrice(i).mul(i.quantity)),
        toDecimal(0)
      )
      .toString()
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
                price: found.addOn.price,
                groupId: found.groupId
              })
            }
          }

          next.unshift({
            id: optimisticId,
            itemId: item.id,
            name: item.name,
            quantity: clampQuantity(input.quantity),
            price: item.price,
            compareAtPrice: item.compareAtPrice || undefined,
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
        toastActionError(err)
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
        toastActionError(err)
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
        toastActionError(err)
      },
      onSettled: () => {
        invalidateCartDebounced(350)
      }
    })

  const [cartOpen, setCartOpen] = useState(false)
  const [checkoutOpen, setCheckoutOpen] = useState(false)

  const notice = chargeNotice(
    data.restaurant.charges,
    data.restaurant.currencyCode
  )
  // Priced on the server by the same code checkout runs, so the total shown is
  // the total the order is placed at. The key carries the cart's lines, so any
  // change to the cart asks again; optimistic lines wait for the real ones.
  const cartSignature = typedCartItems
    .filter(item => !item.error && item.quantity > 0)
    .map(item => `${item.id}:${item.quantity}`)
    .join(',')
  const { data: cartPreview } = useSafeActionQuery(
    `${CART_TOTALS_QUERY_KEY}:${cartSignature}`,
    getCartTotalsAction,
    cartInput,
    {
      enabled:
        enableCart &&
        (cartOpen || checkoutOpen) &&
        cartSignature !== '' &&
        !cartSignature.includes('optimistic-'),
      // A charge or price can change while the cart is open, so opening the
      // cart or checkout always asks again rather than reusing an old total.
      staleTime: 0,
      refetchOnWindowFocus: false
    }
  )
  const [successOrder, setSuccessOrder] = useState<{
    id: string
    orderNumber: string
  } | null>(null)

  const { data: recentOrders } = useSafeActionQuery(
    RECENT_ORDERS_QUERY_KEY,
    getRecentGuestOrdersAction,
    { restaurantId: data.restaurant.id, tableCode: data.table.code },
    {
      enabled: enableCart,
      staleTime: 0,
      refetchInterval: 15_000,
      refetchOnWindowFocus: true
    }
  )

  const typedRecentOrders = useMemo(
    () => (recentOrders || []) as RecentGuestOrder[],
    [recentOrders]
  )

  // The review dialog lives at the menu root so it can auto-open over any
  // screen, not only the Orders tab. The prompted set keeps the dialog from
  // reopening on every 10s poll for an order the guest already saw.
  const [reviewOrder, setReviewOrder] = useState<RecentGuestOrder | null>(null)
  const promptedReviewRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    const pending = typedRecentOrders.find(
      order =>
        order.status === 'completed' &&
        !order.review &&
        !promptedReviewRef.current.has(order.id)
    )
    if (pending) {
      promptedReviewRef.current.add(pending.id)
      setReviewOrder(pending)
    }
  }, [typedRecentOrders])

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
      if (vegOnly && !VEG_TYPES.has(item.type)) return false
      if (filterCount > 0 && !selectedTypes.has(item.type)) return false
      const name = normalize(item.name)
      const desc = normalize(item.description || '')
      return name.includes(searchNorm) || desc.includes(searchNorm)
    })
  }, [data.menuItems, searchNorm, selectedTypes, filterCount, vegOnly])

  const visibleItems: MenuItem[] = useMemo(() => {
    if (!activeCategory) return []
    if (filterCount === 0 && !vegOnly) return activeCategory.items
    return activeCategory.items.filter(item => {
      if (vegOnly && !VEG_TYPES.has(item.type)) return false
      if (filterCount > 0 && !selectedTypes.has(item.type)) return false
      return true
    })
  }, [activeCategory, selectedTypes, filterCount, vegOnly])

  const layoutHasCart = enableCart && cartTotals.itemCount > 0

  return (
    <div className="bg-background text-foreground min-h-dvh overflow-x-hidden">
      {/* Welcome splash screen */}
      {showSplash ? (
        <div className="bg-background fixed inset-0 z-100 flex flex-col">
          <div className="flex flex-1 flex-col items-center justify-center gap-6 p-8">
            {data.restaurant.logoUrl ? (
              <div className="relative size-24 overflow-hidden rounded-2xl shadow-lg">
                <Image
                  src={data.restaurant.logoUrl}
                  alt={data.restaurant.name}
                  fill
                  sizes="96px"
                  className="object-cover"
                  unoptimized={data.restaurant.logoUrl.startsWith('data:')}
                />
              </div>
            ) : null}
            <div className="flex flex-col items-center gap-2 text-center">
              <p className="text-muted-foreground text-sm font-medium tracking-widest uppercase">
                Welcome to
              </p>
              <h1 className="font-heading text-4xl font-bold">
                {data.restaurant.name}
              </h1>
            </div>
            <Button
              size="lg"
              className="mt-2 min-w-40"
              onClick={() => {
                haptics.tap()
                setShowSplash(false)
              }}
            >
              Browse Menu
            </Button>
          </div>
          <div className="flex justify-center pb-8">
            <PoweredByBrand />
          </div>
        </div>
      ) : null}

      {/* Main content header */}
      <header className="border-b">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            {data.restaurant.logoUrl ? (
              <div className="relative size-8 shrink-0 overflow-hidden rounded-md">
                <Image
                  src={data.restaurant.logoUrl}
                  alt={data.restaurant.name}
                  fill
                  sizes="32px"
                  className="object-cover"
                  unoptimized={data.restaurant.logoUrl.startsWith('data:')}
                />
              </div>
            ) : null}
            <div className="min-w-0">
              <div className="font-heading truncate text-base font-medium">
                {data.restaurant.name}
              </div>
              <div className="text-muted-foreground truncate text-sm">
                {data.table.name}
              </div>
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
                className="hidden shrink-0 md:inline-flex"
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
              <div className="space-y-2">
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
                <VegOnlyToggle
                  active={vegOnly}
                  className="w-full justify-center"
                  onClick={() => {
                    haptics.tap()
                    setVegOnly(v => !v)
                  }}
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
              showOrdersNav
                ? layoutHasCart
                  ? 'pb-[calc(8.5rem+env(safe-area-inset-bottom))]'
                  : 'pb-[calc(4.5rem+env(safe-area-inset-bottom))]'
                : 'pb-8',
              layoutHasCart ? 'md:pb-24' : 'md:pb-8'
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
                <VegOnlyToggle
                  active={vegOnly}
                  iconOnly
                  onClick={() => {
                    haptics.tap()
                    setVegOnly(v => !v)
                  }}
                />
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
          timeZone={data.restaurant.timezone}
          hasCart={layoutHasCart}
          onReview={setReviewOrder}
        />
      ) : null}

      <ReviewDialog order={reviewOrder} onClose={() => setReviewOrder(null)} />

      {/* Cart bottom bar. Mobile uses the Cart tab. */}
      {layoutHasCart ? (
        <div className="fixed inset-x-0 bottom-0 z-40 hidden md:block">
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
        showFooter={enableCart}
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
        preview={cartPreview ?? null}
        notice={notice}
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
        guestDetails={data.restaurant.guestDetails}
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        restaurantId={data.restaurant.id}
        tableCode={data.table.code}
        haptics={haptics}
        currencyCode={data.restaurant.currencyCode}
        preview={cartPreview ?? null}
        notice={notice}
        onSuccess={order => {
          setCheckoutOpen(false)
          setSuccessOrder(order)

          queryClient.invalidateQueries({
            queryKey: [CART_QUERY_KEY, cartInput]
          })
          queryClient.invalidateQueries({
            queryKey: [
              RECENT_ORDERS_QUERY_KEY,
              { restaurantId: data.restaurant.id, tableCode: data.table.code }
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

      {/* Mobile bottom bar: Place Order CTA attached on top of the tab nav */}
      {showOrdersNav ? (
        <div className="fixed inset-x-0 bottom-0 z-50 md:hidden">
          {layoutHasCart ? (
            <div className="bg-background/95 supports-backdrop-filter:bg-background/75 border-t backdrop-blur">
              <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <div className="truncate text-sm font-medium">
                    {cartTotals.itemCount} item
                    {cartTotals.itemCount === 1 ? '' : 's'} in cart
                  </div>
                  <div className="text-muted-foreground truncate text-sm">
                    Subtotal{' '}
                    {money(data.restaurant.currencyCode, cartTotals.subtotal)}
                  </div>
                </div>
                <Button
                  type="button"
                  className="shrink-0 px-6"
                  onClick={() => {
                    haptics.nudge()
                    setCheckoutOpen(true)
                  }}
                >
                  Place Order
                </Button>
              </div>
            </div>
          ) : null}

          <nav className="bg-background/95 supports-backdrop-filter:bg-background/75 border-t pb-[env(safe-area-inset-bottom)] backdrop-blur">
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
              <BottomNavItem
                active={false}
                Icon={ShoppingBasket}
                label="Cart"
                count={cartTotals.itemCount}
                onClick={() => {
                  haptics.tap()
                  setCartOpen(true)
                }}
              />
            </div>
          </nav>
        </div>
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

function StarRating({
  value,
  size = 'sm'
}: {
  value: number
  size?: 'sm' | 'lg'
}) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {Array.from({ length: 5 }, (_, index) => (
        <Star
          key={index}
          className={cn(
            size === 'lg' ? 'size-7' : 'size-4',
            index < value
              ? 'fill-warning text-warning'
              : 'text-muted-foreground/40'
          )}
        />
      ))}
    </span>
  )
}

function ReviewDialog({
  order,
  onClose
}: {
  order: RecentGuestOrder | null
  onClose: () => void
}) {
  return (
    <Dialog
      open={!!order}
      onOpenChange={open => (!open ? onClose() : undefined)}
    >
      {order ? (
        <ReviewDialogForm key={order.id} order={order} onClose={onClose} />
      ) : null}
    </Dialog>
  )
}

/** Form body keyed by order id so rating/comment reset without an Effect. */
function ReviewDialogForm({
  order,
  onClose
}: {
  order: RecentGuestOrder
  onClose: () => void
}) {
  const queryClient = useQueryClient()
  const [rating, setRating] = useState(order.review?.rating ?? 5)
  const [comment, setComment] = useState(order.review?.comment ?? '')

  const { mutate, isPending } = useSafeActionMutation(submitOrderReviewAction, {
    onSuccess: () => {
      toastSuccessMessage('Thanks for your review!')
      queryClient.invalidateQueries({ queryKey: [RECENT_ORDERS_QUERY_KEY] })
      onClose()
    },
    onError: error => {
      toastActionError(error, 'Failed to submit review')
    }
  })

  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>
          {order.review ? 'Edit your review' : 'Rate your order'}
        </DialogTitle>
        <DialogDescription>
          {`How was order #${order.orderNumber}? Your rating helps the restaurant improve.`}
        </DialogDescription>
      </DialogHeader>

      <div className="flex flex-col gap-4">
        <div className="flex justify-center gap-1">
          {Array.from({ length: 5 }, (_, index) => {
            const value = index + 1
            return (
              <Button
                key={value}
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setRating(value)}
                aria-label={`${value} star rating`}
              >
                <Star
                  className={cn(
                    'size-7',
                    value <= rating
                      ? 'fill-warning text-warning'
                      : 'text-muted-foreground/40'
                  )}
                />
              </Button>
            )
          })}
        </div>

        <Textarea
          value={comment}
          onChange={event => setComment(event.target.value)}
          placeholder="Tell us more (optional)…"
          className="min-h-28"
          maxLength={3000}
        />
      </div>

      <DialogFooter>
        <Button
          onClick={() => mutate({ orderId: order.id, rating, comment })}
          disabled={isPending}
        >
          {order.review ? 'Update review' : 'Submit review'}
        </Button>
      </DialogFooter>
    </DialogContent>
  )
}

function OrdersScreen({
  orders,
  currencyCode,
  timeZone,
  hasCart,
  onReview
}: {
  orders: RecentGuestOrder[]
  currencyCode: string
  /** The restaurant's zone: a guest reads order times as the kitchen sees them. */
  timeZone: string
  hasCart: boolean
  onReview: (order: RecentGuestOrder) => void
}) {
  return (
    <div
      className={cn(
        'mx-auto w-full max-w-6xl px-3 pt-3',
        hasCart
          ? 'pb-[calc(8.5rem+env(safe-area-inset-bottom))]'
          : 'pb-[calc(4.5rem+env(safe-area-inset-bottom))]',
        hasCart ? 'md:pb-24' : 'md:pb-12'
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
                      {formatDate(placedAt, {
                        short: true,
                        noYear: true,
                        time: true,
                        timeZone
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

                {order.charges.length > 0 ? (
                  <ul className="text-muted-foreground mt-3 space-y-1 border-t pt-3 text-sm">
                    {order.charges.map((charge, index) => (
                      <li key={index} className="flex justify-between gap-2">
                        <span>{chargeLabel(charge)}</span>
                        <span>{money(currencyCode, charge.amount)}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="mt-3 flex items-center justify-between border-t pt-3 text-sm">
                  <span className="text-muted-foreground">Total</span>
                  <span className="font-semibold">
                    {money(currencyCode, order.total)}
                  </span>
                </div>

                {order.status === 'completed' ? (
                  <div className="mt-3 flex items-center justify-between gap-3 border-t pt-3">
                    {order.review ? (
                      <>
                        <StarRating value={order.review.rating} />
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onReview(order)}
                        >
                          Edit review
                        </Button>
                      </>
                    ) : (
                      <>
                        <span className="text-muted-foreground text-sm">
                          Enjoyed your meal?
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onReview(order)}
                        >
                          <Star className="mr-1.5 size-4" />
                          Rate your order
                        </Button>
                      </>
                    )}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

function VegOnlyToggle({
  active,
  onClick,
  iconOnly = false,
  className
}: {
  active: boolean
  onClick: () => void
  iconOnly?: boolean
  className?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      aria-label="Show vegetarian items only"
      title="Veg only"
      className={cn(
        'ring-offset-background focus-visible:ring-ring flex shrink-0 items-center justify-center rounded-md border transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none',
        iconOnly ? 'size-9' : 'h-9 gap-2 px-3 text-sm font-medium',
        active
          ? 'border-success/50 bg-success/10 text-success'
          : 'border-input text-muted-foreground hover:text-foreground',
        className
      )}
    >
      <span
        className={cn(
          'inline-flex shrink-0 items-center justify-center rounded-sm border',
          iconOnly ? 'size-5' : 'size-4',
          active ? 'border-success' : 'border-muted-foreground'
        )}
        aria-hidden="true"
      >
        <span
          className={cn(
            'rounded-full',
            iconOnly ? 'size-2.5' : 'size-2',
            active ? 'bg-success' : 'bg-muted-foreground'
          )}
        />
      </span>
      {iconOnly ? null : 'Veg only'}
    </button>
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
    <Card
      size="sm"
      className={cn(
        'relative gap-0 py-0',
        item.isFeatured && item.isAvailable && 'ring-primary/30 ring-2'
      )}
    >
      {!item.isAvailable ? (
        <span className="bg-foreground text-background absolute top-3 right-3 z-10 rounded-full px-2.5 py-1 text-xs font-semibold shadow-sm">
          Sold out
        </span>
      ) : null}
      <div
        className={cn(
          'flex items-start gap-3 p-3',
          enableCart && 'pb-5',
          !item.isAvailable && 'opacity-50 grayscale'
        )}
      >
        <div className="flex min-w-0 flex-1 flex-col">
          {item.isFeatured && item.isAvailable ? (
            <span className="bg-primary/10 text-primary mb-1.5 inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold">
              <Sparkles className="size-3" />
              Popular
            </span>
          ) : null}
          <div className="flex items-start gap-2.5">
            <span
              className={cn(
                'bg-background mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-sm border',
                typeMeta.markerBorderClassName
              )}
              aria-hidden="true"
            >
              <span
                className={cn(
                  'size-2 rounded-full',
                  typeMeta.markerDotClassName
                )}
              />
            </span>
            <span className="sr-only">{typeMeta.label}</span>
            <div className="min-w-0 flex-1">
              <div className="font-heading line-clamp-2 text-base leading-snug font-medium">
                {item.name}
              </div>
              <div className="mt-1 flex items-center gap-2">
                <div className="text-sm font-semibold tabular-nums">
                  {money(currencyCode, item.price)}
                </div>
                {item.compareAtPrice ? (
                  <div className="text-muted-foreground text-xs tabular-nums line-through">
                    {money(currencyCode, item.compareAtPrice)}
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
        </div>

        <div className="relative shrink-0">
          {hasImage ? (
            <div className="ring-border relative size-28 overflow-hidden rounded-2xl ring-1">
              <Image
                src={itemImage!.url!}
                alt={itemImage!.altText || item.name}
                fill
                sizes="112px"
                className="object-cover"
              />
            </div>
          ) : (
            <div className="bg-muted text-muted-foreground ring-border flex size-28 items-center justify-center rounded-2xl ring-1">
              <UtensilsCrossed className="size-7 opacity-40" />
            </div>
          )}

          {enableCart ? (
            <div className="absolute inset-x-0 -bottom-3 flex justify-center">
              {isCustomizable ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full px-4 shadow-sm"
                  onClick={onCustomize}
                  disabled={!item.isAvailable || cartBusy}
                >
                  <Plus className="mr-1" />
                  Add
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
                      cartBusy || !!simpleCartItem?.id.startsWith('optimistic-')
                    }
                    aria-label="Decrease quantity"
                  >
                    <Minus />
                  </Button>
                  <div className="min-w-7 px-1 text-center text-sm font-medium tabular-nums">
                    {quantity}
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    className="rounded-full"
                    onClick={onAddSimple}
                    disabled={cartBusy || quantity >= MAX_ORDER_ITEM_QUANTITY}
                    aria-label="Increase quantity"
                  >
                    <Plus />
                  </Button>
                </div>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="rounded-full px-4 shadow-sm"
                  onClick={onAddSimple}
                  disabled={!item.isAvailable || cartBusy}
                >
                  <Plus className="mr-1" />
                  Add
                </Button>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </Card>
  )
}

function CartSheet({
  open,
  onOpenChange,
  currencyCode,
  tableName,
  haptics,
  items,
  preview,
  notice,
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
  preview: CartPreview
  notice: string | null
  busy: boolean
  onIncrement: (item: CartItem) => void
  onDecrement: (item: CartItem) => void
  onRemove: (item: CartItem) => void
  onCheckout: () => void
}) {
  const usableItems = items.filter(i => !i.error && i.quantity > 0)
  const subtotal = usableItems
    .reduce((acc, i) => acc.add(lineUnitPrice(i).mul(i.quantity)), toDecimal(0))
    .toString()

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="data-[side=right]:w-full data-[side=right]:sm:max-w-md"
      >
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
                const lineTotal = lineUnitPrice(ci).mul(ci.quantity).toString()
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
                              ci.quantity >= MAX_ORDER_ITEM_QUANTITY
                            }
                            aria-label="Increase quantity"
                          >
                            <Plus />
                          </Button>
                        </div>

                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="text-muted-foreground hover:text-destructive"
                          onClick={() => {
                            haptics.tap()
                            onRemove(ci)
                          }}
                          disabled={busy || optimistic}
                          aria-label={`Remove ${ci.name}`}
                        >
                          <Trash2 />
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
          <CartSummary
            currencyCode={currencyCode}
            subtotal={subtotal}
            preview={preview}
            notice={notice}
          />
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

/**
 * The money lines under a cart: the subtotal, then the charges, tax, and total
 * once the server has priced the cart. Until then the charge notice tells the
 * guest what will be added.
 */
function CartSummary({
  currencyCode,
  subtotal,
  preview,
  notice
}: {
  currencyCode: string
  /** Browser sum of the lines, shown while the server figures load. */
  subtotal: string
  preview: CartPreview
  notice: string | null
}) {
  const hasTax = preview && toDecimal(preview.tax).gt(0)
  return (
    <div className="space-y-1 text-sm">
      <div className="flex items-center justify-between">
        <div className="text-muted-foreground">Subtotal</div>
        <div className="font-medium">
          {money(currencyCode, preview?.items ?? subtotal)}
        </div>
      </div>
      {preview?.charges.map(charge => (
        <div
          key={charge.name}
          className="text-muted-foreground flex items-center justify-between"
        >
          <div>{chargeLabel(charge)}</div>
          <div>{money(currencyCode, charge.amount)}</div>
        </div>
      ))}
      {hasTax && (
        <div className="text-muted-foreground flex items-center justify-between">
          <div>Tax</div>
          <div>{money(currencyCode, preview.tax)}</div>
        </div>
      )}
      {preview ? (
        <div className="flex items-center justify-between font-semibold">
          <div>Total</div>
          <div>{money(currencyCode, preview.total)}</div>
        </div>
      ) : (
        notice && <p className="text-muted-foreground text-xs">{notice}</p>
      )}
    </div>
  )
}

/** A checkout field label, marked when the guest may leave it blank. */
function guestFieldLabel(label: string, mode: GuestFieldMode) {
  return mode === 'optional' ? `${label} (optional)` : label
}

const CheckoutDialog: FC<{
  guestInfo: MenuData['guestInfo']
  guestDetails: MenuData['restaurant']['guestDetails']
  open: boolean
  onOpenChange: (open: boolean) => void
  restaurantId: string
  tableCode: string
  haptics: Haptics
  currencyCode: string
  preview: CartPreview
  notice: string | null
  onSuccess: (order: { id: string; orderNumber: string }) => void
}> = ({
  guestInfo,
  guestDetails,
  open,
  onOpenChange,
  restaurantId,
  tableCode,
  haptics,
  currencyCode,
  preview,
  notice,
  onSuccess
}) => {
  const showPhone = guestDetails.guestPhoneMode !== 'off'
  const showEmail = guestDetails.guestEmailMode !== 'off'
  const {
    register,
    handleSubmit,
    formState: { errors }
  } = useForm<CheckoutInput>({
    resolver: zodResolver(checkoutSchemaFor(guestDetails)),
    defaultValues: {
      restaurantId,
      tableCode,
      customerName: guestInfo.name || undefined,
      // A field the restaurant turned off is never sent.
      customerPhone: showPhone ? guestInfo.phone || undefined : undefined,
      customerEmail: showEmail ? guestInfo.email || undefined : undefined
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
      toastActionError(err)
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

        {notice && (
          <p className="bg-muted/50 rounded-lg px-3 py-2 text-sm">{notice}</p>
        )}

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

          {showPhone && (
            <Field>
              <FieldLabel>
                {guestFieldLabel('Phone number', guestDetails.guestPhoneMode)}
              </FieldLabel>
              <FieldContent>
                <Input
                  {...register('customerPhone')}
                  placeholder="+1 555 0100"
                  type="tel"
                  autoComplete="tel"
                />
                <FieldError errors={[errors.customerPhone]} />
              </FieldContent>
            </Field>
          )}

          {showEmail && (
            <Field>
              <FieldLabel>
                {guestFieldLabel('Email', guestDetails.guestEmailMode)}
              </FieldLabel>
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
          )}

          <Field>
            <FieldLabel>Special notes (optional)</FieldLabel>
            <FieldContent>
              <Input
                {...register('customerNotes')}
                placeholder="e.g. no onions, extra sauce"
              />
              <FieldError errors={[errors.customerNotes]} />
            </FieldContent>
          </Field>

          <DialogFooter className="pt-2">
            <Button type="submit" className="w-full" disabled={isPending}>
              {isPending
                ? 'Placing Order…'
                : preview
                  ? `Confirm Order · ${money(currencyCode, preview.total)}`
                  : 'Confirm Order'}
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
