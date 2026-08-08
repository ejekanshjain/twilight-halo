import 'server-only'

import { createId } from '@paralleldrive/cuid2'
import { and, asc, desc, eq, isNull } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { db } from '~/db'
import {
  cartItemsTable,
  cartsTable,
  guestSessionsTable,
  menuItemAddOnGroupsTable,
  menuItemAddOnsTable,
  menuItemImagesTable,
  restaurantTablesTable,
  restaurantsTable
} from '~/db/schema'
import { resolveAddOnSelection } from '~/lib/add-ons'
import { toDecimal } from '~/lib/calculation'
import {
  CART_COOKIE_MAX_AGE,
  CART_SESSION_COOKIE_NAME,
  GUEST_SESSION_COOKIE_MAX_AGE,
  GUEST_SESSION_COOKIE_NAME
} from '~/lib/constants'
import { resolveImageUrl } from '~/lib/storage'

export async function handleGuestSession(create: true): Promise<string>
export async function handleGuestSession(
  create?: false
): Promise<string | undefined>

export async function handleGuestSession(create = false) {
  const cookieStore = await cookies()

  let guestSessionId = cookieStore.get(GUEST_SESSION_COOKIE_NAME)?.value

  if (guestSessionId) {
    const existing = await db.query.guestSessionsTable.findFirst({
      where: eq(guestSessionsTable.id, guestSessionId),
      columns: { id: true }
    })
    if (!existing) {
      guestSessionId = undefined
      cookieStore.delete(GUEST_SESSION_COOKIE_NAME)
    }
  }

  if (!guestSessionId && create) {
    guestSessionId = guestSessionsTable.id.defaultFn
      ? (guestSessionsTable.id.defaultFn() as string)
      : createId()
    await db
      .insert(guestSessionsTable)
      .values({
        id: guestSessionId,
        name: 'guest ' + Date.now()
      })
      .onConflictDoNothing()

    cookieStore.set(GUEST_SESSION_COOKIE_NAME, guestSessionId, {
      httpOnly: true,
      secure: true,
      maxAge: GUEST_SESSION_COOKIE_MAX_AGE,
      sameSite: 'lax',
      path: '/'
    })
  }

  return guestSessionId
}

export async function handleCartSession({
  restaurantId,
  tableId,
  guestSessionId,
  create = false
}: {
  restaurantId: string
  tableId: string
  guestSessionId?: string
  create?: boolean
}) {
  const cookieName = `${CART_SESSION_COOKIE_NAME}_${restaurantId}_${tableId}`
  const cookieStore = await cookies()

  let cartSessionId = cookieStore.get(cookieName)?.value

  if (!cartSessionId && !create) {
    return
  }

  const [restaurant, table] = await Promise.all([
    db.query.restaurantsTable.findFirst({
      where: eq(restaurantsTable.id, restaurantId),
      columns: {
        id: true,
        enableOrdering: true
      }
    }),
    db.query.restaurantTablesTable.findFirst({
      where: and(
        eq(restaurantTablesTable.id, tableId),
        eq(restaurantTablesTable.restaurantId, restaurantId),
        eq(restaurantTablesTable.isActive, true)
      ),
      columns: { id: true }
    })
  ])

  if (!restaurant?.enableOrdering || !table) return

  if (cartSessionId) {
    // A cookie value that doesn't resolve to a cart owned by this
    // restaurant/table (forged, stale, or cross-tenant) is discarded rather
    // than trusted. When create is true a fresh cart is minted below.
    const existingCart = await db.query.cartsTable.findFirst({
      where: and(
        eq(cartsTable.id, cartSessionId),
        eq(cartsTable.restaurantId, restaurantId),
        eq(cartsTable.tableId, tableId)
      ),
      columns: {
        id: true
      }
    })

    if (!existingCart) {
      cartSessionId = undefined
    }
  }

  if (!cartSessionId) {
    if (!create) {
      // Drop a stale/forged cookie so the client does not keep replaying it.
      cookieStore.delete(cookieName)
      return
    }

    cartSessionId = cartsTable.id.defaultFn
      ? (cartsTable.id.defaultFn() as string)
      : createId()

    await db
      .insert(cartsTable)
      .values({
        id: cartSessionId,
        restaurantId,
        tableId,
        guestSessionId: guestSessionId ?? null
      })
      .onConflictDoNothing()
  }

  if (guestSessionId) {
    await db
      .update(cartsTable)
      .set({ guestSessionId })
      .where(
        and(eq(cartsTable.id, cartSessionId), isNull(cartsTable.guestSessionId))
      )
  }

  cookieStore.set(cookieName, cartSessionId, {
    httpOnly: true,
    secure: true,
    maxAge: CART_COOKIE_MAX_AGE,
    sameSite: 'lax',
    path: '/'
  })

  return cartSessionId
}

export type CartItem = {
  id: string
  itemId: string
  name: string
  categoryName?: string | null
  quantity: number
  price: number
  priceWithAddOns: number
  compareAtPrice?: number | null
  imageUrl?: string | null
  imageAltText?: string | null
  isTaxable: boolean
  taxClassId?: string | null
  addOns?: {
    id: string
    addOnId: string
    name: string
    price: number
    groupId: string
  }[]
  error: boolean
}

export const getCartItemsHelper = async (
  cartId: string,
  restaurantId: string
) => {
  const items = await db.query.cartItemsTable.findMany({
    where: eq(cartItemsTable.cartId, cartId),
    columns: {
      id: true,
      quantity: true
    },
    with: {
      addOns: {
        columns: {
          id: true,
          addOnId: true
        }
      },
      menuItem: {
        columns: {
          id: true,
          status: true,
          name: true,
          price: true,
          compareAtPrice: true,
          isAvailable: true,
          isTaxable: true,
          taxClassId: true,
          restaurantId: true
        },
        with: {
          category: {
            columns: {
              name: true
            }
          },
          images: {
            columns: {
              id: true,
              url: true,
              altText: true
            },
            orderBy: asc(menuItemImagesTable.sortOrder),
            limit: 1
          },
          addOnGroups: {
            columns: {
              id: true,
              name: true,
              isRequired: true,
              minSelections: true,
              maxSelections: true
            },
            orderBy: asc(menuItemAddOnGroupsTable.sortOrder),
            with: {
              addOns: {
                columns: {
                  id: true,
                  name: true,
                  price: true,
                  groupId: true,
                  isAvailable: true
                },
                orderBy: asc(menuItemAddOnsTable.sortOrder)
              }
            }
          }
        }
      }
    },
    orderBy: desc(cartItemsTable.createdAt)
  })

  const cartItems: CartItem[] = []
  for (const item of items) {
    if (item.menuItem.restaurantId !== restaurantId) {
      await db.delete(cartItemsTable).where(eq(cartItemsTable.id, item.id))
      continue
    }

    let error = false

    if (item.menuItem.status !== 'active' || !item.menuItem.isAvailable) {
      error = true
    }

    const resolution = resolveAddOnSelection(
      item.menuItem.addOnGroups,
      item.addOns.map(addOn => addOn.addOnId)
    )

    let itemAddOns: CartItem['addOns'] = []
    let selectedAddOnPriceTotal = toDecimal(0)

    if (!resolution.valid) {
      error = true
    } else {
      selectedAddOnPriceTotal = resolution.addOnPriceTotal
      // Re-attach the cart_item_add_on row id to each resolved add-on so the
      // client can address individual selections.
      const cartRowIdByAddOnId = new Map(
        item.addOns.map(addOn => [addOn.addOnId, addOn.id])
      )
      itemAddOns = resolution.addOns.map(addOn => ({
        id: cartRowIdByAddOnId.get(addOn.addOnId) ?? addOn.addOnId,
        addOnId: addOn.addOnId,
        name: addOn.name,
        price: addOn.price,
        groupId: addOn.groupId
      }))
    }

    cartItems.push({
      id: item.id,
      itemId: item.menuItem.id,
      name: item.menuItem.name,
      categoryName: item.menuItem.category?.name ?? null,
      quantity: error ? 0 : item.quantity,
      price: error ? 0 : Number(item.menuItem.price),
      priceWithAddOns: error
        ? 0
        : toDecimal(item.menuItem.price)
            .add(selectedAddOnPriceTotal)
            .toNumber(),
      compareAtPrice: error
        ? 0
        : item.menuItem.compareAtPrice
          ? Number(item.menuItem.compareAtPrice)
          : undefined,
      imageUrl: resolveImageUrl(item.menuItem.images[0]?.url),
      imageAltText: item.menuItem.images[0]?.altText,
      isTaxable: item.menuItem.isTaxable,
      taxClassId: item.menuItem.taxClassId,
      addOns: itemAddOns,
      error
    })
  }

  return cartItems
}
