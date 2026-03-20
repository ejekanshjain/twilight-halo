/**
 * @fileoverview Server actions for shopping cart operations.
 *
 * Handles cart session management, item operations (add/update/remove),
 * and retrieving cart contents with pricing and add-on details.
 *
 * Enforces business rules:
 * - Max items per cart: 20 different items
 * - Max quantity per item: 20 units
 * - Only active, available items allowed
 * - Validates add-on selections
 *
 * @module app/(menu)/actions/cart
 */

'use server'

import { and, count, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~/db'
import {
  cartItemAddOnsTable,
  cartItemsTable,
  menuItemAddOnsTable,
  menuItemsTable
} from '~/db/schema'
import { MAX_CART_ITEM_QUANTITY, MAX_CART_TOTAL_ITEMS } from '~/lib/constants'
import { actionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'
import { getCartItemsHelper, handleCartSession } from './lib'

/**
 * Retrieves all items in the user's cart for a restaurant.
 *
 * @param {Object} input - Action input
 * @param {string} input.restaurantId - Restaurant ID
 * @returns Array of cart items with details, or null if cart doesn't exist
 */
export const getCartItems = actionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation
    })
  )
  .action(async ({ parsedInput: { restaurantId } }) => {
    try {
      const cartSessionId = await handleCartSession(restaurantId)
      if (!cartSessionId) return null

      return await getCartItemsHelper(cartSessionId)
    } catch (err) {
      console.error('Actions Error: getCartItems', err)
      return null
    }
  })

export const addToCart = actionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      itemId: stringValidation,
      quantity: z.int().positive().min(1).max(MAX_CART_ITEM_QUANTITY),
      addOnIds: z.array(stringValidation).nullish()
    })
  )
  .action(
    async ({ parsedInput: { restaurantId, itemId, quantity, addOnIds } }) => {
      try {
        const [cartSessionId, item] = await Promise.all([
          handleCartSession(restaurantId),
          db.query.menuItemsTable.findFirst({
            where: and(
              eq(menuItemsTable.id, itemId),
              eq(menuItemsTable.restaurantId, restaurantId),
              eq(menuItemsTable.status, 'active'),
              eq(menuItemsTable.isAvailable, true)
            ),
            columns: {
              id: true
            },
            with: {
              addOnGroups: {
                columns: {
                  id: true,
                  isRequired: true,
                  minSelections: true,
                  maxSelections: true
                },
                with: {
                  addOns: {
                    where: eq(menuItemAddOnsTable.isAvailable, true),
                    columns: {
                      id: true
                    }
                  }
                }
              }
            }
          })
        ])

        if (!cartSessionId || !item) {
          return null
        }

        return await db.transaction(async tx => {
          const [existingCartItems, totalCartItems] = await Promise.all([
            tx.query.cartItemsTable.findMany({
              where: and(
                eq(cartItemsTable.cartId, cartSessionId),
                eq(cartItemsTable.menuItemId, itemId)
              ),
              columns: {
                id: true,
                quantity: true
              },
              with: {
                addOns: {
                  columns: {
                    addOnId: true
                  }
                }
              }
            }),
            tx
              .select({
                count: count()
              })
              .from(cartItemsTable)
              .where(and(eq(cartItemsTable.cartId, cartSessionId)))
          ])

          if ((totalCartItems[0]?.count || 0) >= MAX_CART_TOTAL_ITEMS) {
            return null
          }

          if (existingCartItems.length) {
            const newItemAddOnsString = JSON.stringify(addOnIds?.sort() || [])

            for (const existingCartItem of existingCartItems) {
              const existingAddOnIdsString = JSON.stringify(
                existingCartItem.addOns.map(addOn => addOn.addOnId).sort()
              )

              if (existingAddOnIdsString === newItemAddOnsString) {
                if (
                  Math.round(existingCartItem.quantity + quantity) >
                  MAX_CART_ITEM_QUANTITY
                ) {
                  return null
                }

                await tx
                  .update(cartItemsTable)
                  .set({
                    quantity: existingCartItem.quantity + quantity
                  })
                  .where(eq(cartItemsTable.id, existingCartItem.id))

                return true
              }
            }
          }

          if (item.addOnGroups.length) {
            const groupedSelectedAddOns: Record<string, string[]> = {}
            for (const group of item.addOnGroups) {
              for (const addOn of group.addOns) {
                if (addOnIds?.includes(addOn.id)) {
                  if (!groupedSelectedAddOns[group.id]) {
                    groupedSelectedAddOns[group.id] = []
                  }
                  groupedSelectedAddOns[group.id]!.push(addOn.id)
                }
              }
            }

            if (
              Object.values(groupedSelectedAddOns).flat().length !==
              (addOnIds?.length || 0)
            ) {
              return null
            }

            for (const group of item.addOnGroups) {
              const selectedAddOnsForGroup =
                groupedSelectedAddOns[group.id] || []

              if (group.isRequired && !selectedAddOnsForGroup.length) {
                return null
              }

              if (
                group.minSelections &&
                selectedAddOnsForGroup.length < group.minSelections
              ) {
                return null
              }

              if (
                group.maxSelections &&
                selectedAddOnsForGroup.length > group.maxSelections
              ) {
                return null
              }
            }
          }

          const [newCartItem] = await tx
            .insert(cartItemsTable)
            .values({
              cartId: cartSessionId,
              menuItemId: itemId,
              quantity
            })
            .returning({
              id: cartItemsTable.id
            })

          if (!newCartItem) {
            throw new Error('Failed to add item to cart in db')
          }

          if (item.addOnGroups.length && addOnIds?.length) {
            await tx.insert(cartItemAddOnsTable).values(
              addOnIds.map(addOnId => ({
                cartItemId: newCartItem.id,
                addOnId
              }))
            )
          }

          return true
        })
      } catch (err) {
        console.error('Actions Error: addToCart', err)
        return null
      }
    }
  )

export const updateCartItemQuantity = actionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      cartItemId: stringValidation,
      quantity: z.int().gte(0).max(MAX_CART_ITEM_QUANTITY)
    })
  )
  .action(async ({ parsedInput: { restaurantId, cartItemId, quantity } }) => {
    try {
      const cartSessionId = await handleCartSession(restaurantId)
      if (!cartSessionId) return null

      if (!quantity) {
        await db
          .delete(cartItemsTable)
          .where(
            and(
              eq(cartItemsTable.id, cartItemId),
              eq(cartItemsTable.cartId, cartSessionId)
            )
          )
      } else {
        await db
          .update(cartItemsTable)
          .set({ quantity })
          .where(
            and(
              eq(cartItemsTable.id, cartItemId),
              eq(cartItemsTable.cartId, cartSessionId)
            )
          )
      }

      return true
    } catch (err) {
      console.error('Actions Error: updateCartItemQuantity', err)
      return null
    }
  })

export const removeCartItem = actionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      cartItemId: stringValidation
    })
  )
  .action(async ({ parsedInput: { restaurantId, cartItemId } }) => {
    try {
      const cartSessionId = await handleCartSession(restaurantId)
      if (!cartSessionId) return null

      await db
        .delete(cartItemsTable)
        .where(
          and(
            eq(cartItemsTable.id, cartItemId),
            eq(cartItemsTable.cartId, cartSessionId)
          )
        )

      return true
    } catch (err) {
      console.error('Actions Error: removeCartItem', err)
      return null
    }
  })
