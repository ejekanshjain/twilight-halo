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
import { loadOrderCharges } from '~/lib/charges'
import {
  CART_COOKIE_MAX_AGE,
  CART_SESSION_COOKIE_NAME,
  GUEST_SESSION_COOKIE_MAX_AGE,
  GUEST_SESSION_COOKIE_NAME
} from '~/lib/constants'
import { currencyDigits } from '~/lib/currency'
import { AppError, AppErrorCode } from '~/lib/errors'
import { isAtScale, money, moneyString } from '~/lib/money'
import {
  loadTaxRatesByClass,
  taxTreatmentFor,
  type OrderLine
} from '~/lib/orders'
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

/**
 * The active table behind a guest menu link. Returns undefined once staff
 * give the table a new link or turn it off, so old links stop working.
 */
export async function findGuestTable(restaurantId: string, tableCode: string) {
  return await db.query.restaurantTablesTable.findFirst({
    where: and(
      eq(restaurantTablesTable.restaurantId, restaurantId),
      eq(restaurantTablesTable.code, tableCode),
      eq(restaurantTablesTable.isActive, true)
    ),
    columns: { id: true }
  })
}

/**
 * Like `findGuestTable`, but tells the guest to rescan when the link no
 * longer works. Cart and checkout actions call it when they find no cart.
 */
export async function assertGuestTable(
  restaurantId: string,
  tableCode: string
) {
  const table = await findGuestTable(restaurantId, tableCode)
  if (!table) {
    throw new AppError(
      AppErrorCode.NOT_FOUND,
      'This table link no longer works. Scan the QR code on your table again.'
    )
  }
  return table
}

/**
 * The guest's cart for one table link, or undefined when there is none, the
 * link no longer works, or ordering is off. Pass `create` to start a cart.
 */
export async function handleCartSession({
  restaurantId,
  tableCode,
  guestSessionId,
  create = false
}: {
  restaurantId: string
  tableCode: string
  guestSessionId?: string
  create?: boolean
}) {
  const cookieName = `${CART_SESSION_COOKIE_NAME}_${restaurantId}_${tableCode}`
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
    findGuestTable(restaurantId, tableCode)
  ])

  if (!restaurant?.enableOrdering || !table) return

  const tableId = table.id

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

  return { id: cartSessionId, tableId }
}

/** Cart line as the customer menu renders it. Money fields are decimal strings. */
export type CartItem = {
  id: string
  itemId: string
  name: string
  categoryName?: string | null
  quantity: number
  price: string
  /** Base price plus every selected add-on; the order line's unit price. */
  priceWithAddOns: string
  compareAtPrice?: string | null
  imageUrl?: string | null
  imageAltText?: string | null
  isTaxable: boolean
  taxClassId?: string | null
  addOns?: {
    id: string
    addOnId: string
    name: string
    price: string
    groupId: string
  }[]
  error: boolean
}

export const getCartItemsHelper = async (
  cartId: string,
  restaurantId: string
) => {
  const [restaurant, items] = await Promise.all([
    db.query.restaurantsTable.findFirst({
      where: eq(restaurantsTable.id, restaurantId),
      columns: { currencyCode: true }
    }),
    db.query.cartItemsTable.findMany({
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
  ])

  if (!restaurant) return []
  const digits = currencyDigits(restaurant.currencyCode)

  const cartItems: CartItem[] = []
  for (const item of items) {
    if (item.menuItem.restaurantId !== restaurantId) {
      await db.delete(cartItemsTable).where(eq(cartItemsTable.id, item.id))
      continue
    }

    let error = false

    // A price below the currency scale is flagged here and refused at
    // checkout, the same way a mis-scaled add-on is.
    if (
      item.menuItem.status !== 'active' ||
      !item.menuItem.isAvailable ||
      !isAtScale(item.menuItem.price, digits)
    ) {
      error = true
    }

    const resolution = resolveAddOnSelection(
      item.menuItem.addOnGroups,
      item.addOns.map(addOn => addOn.addOnId),
      digits
    )

    let itemAddOns: CartItem['addOns'] = []
    let selectedAddOnPriceTotal = money(0)

    if (!resolution.valid) {
      error = true
    } else {
      selectedAddOnPriceTotal = money(resolution.addOnPriceTotal)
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
      price: moneyString(error ? 0 : item.menuItem.price, digits),
      priceWithAddOns: moneyString(
        error ? 0 : money(item.menuItem.price).add(selectedAddOnPriceTotal),
        digits
      ),
      compareAtPrice:
        !error &&
        item.menuItem.compareAtPrice &&
        isAtScale(item.menuItem.compareAtPrice, digits)
          ? moneyString(item.menuItem.compareAtPrice, digits)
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

/**
 * The order lines and charges a cart turns into.
 *
 * Checkout writes exactly this, and the cart preview prices exactly this, so
 * the total a guest sees before ordering is the total the order carries. Pass
 * only usable cart items: an unavailable one carries a zero quantity, which
 * the engine refuses.
 */
export async function buildCartOrder(
  restaurantId: string,
  cartItems: readonly CartItem[]
): Promise<{
  lines: OrderLine[]
  charges: Awaited<ReturnType<typeof loadOrderCharges>>
}> {
  const taxClassIds = [
    ...new Set(
      cartItems.flatMap(item =>
        item.isTaxable && item.taxClassId ? [item.taxClassId] : []
      )
    )
  ]

  const [taxRatesByClass, charges] = await Promise.all([
    loadTaxRatesByClass(db, taxClassIds),
    loadOrderCharges(db, restaurantId, { source: 'qr' })
  ])

  const lines = cartItems.map(item => ({
    menuItemId: item.itemId,
    itemName: item.name,
    categoryName: item.categoryName ?? null,
    quantity: item.quantity,
    // Prices are validated at the currency scale by the engine, so a
    // mis-scaled menu or add-on price fails on write, not on read.
    unitPrice: item.priceWithAddOns,
    isTaxable: item.isTaxable,
    taxClassId: item.taxClassId ?? null,
    ...taxTreatmentFor(item, taxRatesByClass),
    addOns: (item.addOns ?? []).map(addOn => ({
      addOnId: addOn.addOnId,
      addOnName: addOn.name,
      unitPrice: addOn.price
    }))
  }))

  return { lines, charges }
}
