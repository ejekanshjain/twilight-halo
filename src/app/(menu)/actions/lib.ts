/**
 * @fileoverview Helper functions and utilities for cart operations.
 *
 * Provides core cart functionality including session management,
 * cart item fetching, and type definitions. Used internally by cart actions.
 *
 * **Features:**
 * - HTTP-only cookie-based cart sessions
 * - Automatic cart creation on first add
 * - Item validation and filtering
 * - Add-on grouping and pricing
 *
 * @module app/(menu)/actions/lib
 */

import { createId } from '@paralleldrive/cuid2'
import { asc, desc, eq } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { db } from '~/db'
import {
  cartItemsTable,
  cartsTable,
  menuItemAddOnGroupsTable,
  menuItemAddOnsTable,
  menuItemImagesTable,
  restaurantsTable
} from '~/db/schema'
import { toDecimal } from '~/lib/calculation'
import { CART_COOKIE_MAX_AGE, CART_SESSION_COOKIE_NAME } from '~/lib/constants'

/**
 * Manages cart session cookie and creates/retrieves cart ID.
 *
 * Creates HTTP-only session cookie storing cart ID. Validates restaurant
 * has ordering enabled before creating cart.
 *
 * @param {string} restaurantId - Restaurant ID for the cart
 * @returns Cart session ID or undefined if ordering not enabled
 */
export const handleCartSession = async (restaurantId: string) => {
  const restaurant = await db.query.restaurantsTable.findFirst({
    where: eq(restaurantsTable.id, restaurantId),
    columns: {
      id: true,
      enableOrdering: true
    }
  })

  if (!restaurant?.enableOrdering) return

  const cookieName = `${CART_SESSION_COOKIE_NAME}_${restaurantId}`
  const cookieStore = await cookies()

  let cartSessionId = cookieStore.get(cookieName)?.value

  if (!cartSessionId) {
    cartSessionId = cartsTable.id.defaultFn
      ? (cartsTable.id.defaultFn() as string)
      : createId()
  }

  await db
    .insert(cartsTable)
    .values({
      id: cartSessionId,
      restaurantId
    })
    .onConflictDoNothing()

  cookieStore.set(cookieName, cartSessionId, {
    httpOnly: true,
    secure: true,
    maxAge: CART_COOKIE_MAX_AGE,
    sameSite: 'lax',
    path: '/'
  })

  return cartSessionId
}

/**
 * Type representing a single item in the shopping cart.
 *
 * Includes item details, quantity, pricing, images, and selected add-ons.
 * Contains error flag for validation/availability issues.
 */
export type CartItem = {
  id: string
  itemId: string
  name: string
  quantity: number
  price: number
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

export const getCartItemsHelper = async (cartId: string) => {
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
          taxClassId: true
        },
        with: {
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
    let error = false

    if (item.menuItem.status !== 'active' || !item.menuItem.isAvailable) {
      error = true
    }

    const allAddOns = item.menuItem.addOnGroups
      .flatMap(group => group.addOns)
      .filter(addOn => addOn.isAvailable)
      .reduce(
        (obj, curr) => {
          obj[curr.id] = {
            id: curr.id,
            name: curr.name,
            price: curr.price,
            groupId: curr.groupId
          }
          return obj
        },
        {} as Record<
          string,
          { id: string; name: string; price: string; groupId: string }
        >
      )

    const itemAddOns: CartItem['addOns'] = []
    const itemGroupedAddOns: Record<string, CartItem['addOns']> = {}
    let selectedAddOnPriceTotal = toDecimal(0)
    for (const addOn of item.addOns) {
      const addOnData = allAddOns[addOn.addOnId]
      if (!addOnData) {
        error = true
        break
      }
      selectedAddOnPriceTotal.add(addOnData.price)
      const obj = {
        id: addOn.id,
        addOnId: addOn.addOnId,
        name: addOnData.name,
        price: toDecimal(addOnData.price).toNumber(),
        groupId: addOnData.groupId
      }
      itemAddOns.push(obj)

      if (!itemGroupedAddOns[addOnData.groupId]) {
        itemGroupedAddOns[addOnData.groupId] = []
      }

      itemGroupedAddOns[addOnData.groupId]!.push(obj)
    }

    for (const group of item.menuItem.addOnGroups) {
      const selectedAddOns = itemGroupedAddOns[group.id] || []

      if (group.isRequired && !selectedAddOns.length) {
        error = true
        break
      }

      if (group.minSelections && selectedAddOns.length < group.minSelections) {
        error = true
        break
      }

      if (group.maxSelections && selectedAddOns.length > group.maxSelections) {
        error = true
        break
      }
    }

    cartItems.push({
      id: item.id,
      itemId: item.menuItem.id,
      name: item.menuItem.name,
      quantity: error ? 0 : item.quantity,
      price: error ? 0 : Number(item.menuItem.price),
      compareAtPrice: error
        ? 0
        : item.menuItem.compareAtPrice
          ? Number(item.menuItem.compareAtPrice)
          : undefined,
      imageUrl: item.menuItem.images[0]?.url,
      imageAltText: item.menuItem.images[0]?.altText,
      isTaxable: item.menuItem.isTaxable,
      taxClassId: item.menuItem.taxClassId,
      addOns: itemAddOns,
      error
    })
  }

  return cartItems
}
