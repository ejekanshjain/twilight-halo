'use server'

import { and, asc, count, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~/db'
import {
  cartItemAddOnsTable,
  cartItemsTable,
  menuItemAddOnGroupsTable,
  menuItemAddOnsTable,
  menuItemsTable,
  restaurantsTable
} from '~/db/schema'
import { resolveAddOnSelection } from '~/lib/add-ons'
import {
  MAX_CART_TOTAL_ITEMS,
  MAX_LINE_ITEM_ADD_ONS,
  MAX_ORDER_ITEM_QUANTITY
} from '~/lib/constants'
import { currencyDigits } from '~/lib/currency'
import { AppError, AppErrorCode } from '~/lib/errors'
import { actionClient, withWideEvent } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'
import { getCartItemsHelper, handleCartSession } from './lib'

export const getCartItems = actionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      tableId: stringValidation
    })
  )
  .action(
    withWideEvent(
      'getCartItems',
      async ({ parsedInput: { restaurantId, tableId } }) => {
        const cartSessionId = await handleCartSession({
          restaurantId,
          tableId
        })
        if (!cartSessionId) return null

        return await getCartItemsHelper(cartSessionId, restaurantId)
      }
    )
  )

export const addToCart = actionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      tableId: stringValidation,
      itemId: stringValidation,
      quantity: z.int().positive().min(1).max(MAX_ORDER_ITEM_QUANTITY),
      addOnIds: z.array(stringValidation).max(MAX_LINE_ITEM_ADD_ONS).nullish()
    })
  )
  .action(
    withWideEvent(
      'addToCart',
      async ({
        parsedInput: { restaurantId, tableId, itemId, quantity, addOnIds }
      }) => {
        const [cartSessionId, item, restaurant] = await Promise.all([
          handleCartSession({ restaurantId, tableId, create: true }),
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
                  name: true,
                  isRequired: true,
                  minSelections: true,
                  maxSelections: true
                },
                with: {
                  addOns: {
                    where: eq(menuItemAddOnsTable.isAvailable, true),
                    columns: {
                      id: true,
                      name: true,
                      price: true,
                      isAvailable: true
                    },
                    orderBy: asc(menuItemAddOnsTable.sortOrder)
                  }
                },
                orderBy: asc(menuItemAddOnGroupsTable.sortOrder)
              }
            }
          }),
          db.query.restaurantsTable.findFirst({
            where: eq(restaurantsTable.id, restaurantId),
            columns: { currencyCode: true }
          })
        ])

        if (!cartSessionId || !restaurant) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'Could not start a cart session. Reload the page and try again.'
          )
        }

        if (!item) {
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'That menu item is unavailable. Refresh the menu and try again.'
          )
        }

        return await db.transaction(async tx => {
          const existingCartItems = await tx.query.cartItemsTable.findMany({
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
          })

          if (existingCartItems.length) {
            const newItemAddOnsString = JSON.stringify(addOnIds?.sort() || [])

            for (const existingCartItem of existingCartItems) {
              const existingAddOnIdsString = JSON.stringify(
                existingCartItem.addOns.map(addOn => addOn.addOnId).sort()
              )

              if (existingAddOnIdsString === newItemAddOnsString) {
                if (
                  Math.round(existingCartItem.quantity + quantity) >
                  MAX_ORDER_ITEM_QUANTITY
                ) {
                  throw new AppError(
                    AppErrorCode.BAD_REQUEST,
                    `You can add at most ${MAX_ORDER_ITEM_QUANTITY} of this item.`
                  )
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

          let resolvedAddOns: { addOnId: string }[] = []
          if (item.addOnGroups.length) {
            const resolution = resolveAddOnSelection(
              item.addOnGroups,
              addOnIds ?? [],
              currencyDigits(restaurant.currencyCode)
            )
            if (!resolution.valid) {
              throw new AppError(AppErrorCode.BAD_REQUEST, resolution.reason)
            }
            resolvedAddOns = resolution.addOns.map(a => ({
              addOnId: a.addOnId
            }))
          }

          const totalCartItems = await tx
            .select({
              count: count()
            })
            .from(cartItemsTable)
            .where(and(eq(cartItemsTable.cartId, cartSessionId)))

          if ((totalCartItems[0]?.count || 0) >= MAX_CART_TOTAL_ITEMS) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              `Your cart can hold at most ${MAX_CART_TOTAL_ITEMS} different items.`
            )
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
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              'Could not add that item to your cart. Please try again.'
            )
          }

          if (resolvedAddOns.length) {
            await tx.insert(cartItemAddOnsTable).values(
              resolvedAddOns.map(addOn => ({
                cartItemId: newCartItem.id,
                addOnId: addOn.addOnId
              }))
            )
          }

          return true
        })
      }
    )
  )

export const updateCartItemQuantity = actionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      tableId: stringValidation,
      cartItemId: stringValidation,
      quantity: z.int().gte(0).max(MAX_ORDER_ITEM_QUANTITY)
    })
  )
  .action(
    withWideEvent(
      'updateCartItemQuantity',
      async ({
        parsedInput: { restaurantId, tableId, cartItemId, quantity }
      }) => {
        const cartSessionId = await handleCartSession({
          restaurantId,
          tableId
        })
        if (!cartSessionId) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'Your cart session expired. Reload the page and try again.'
          )
        }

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
      }
    )
  )

export const removeCartItem = actionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      tableId: stringValidation,
      cartItemId: stringValidation
    })
  )
  .action(
    withWideEvent(
      'removeCartItem',
      async ({ parsedInput: { restaurantId, tableId, cartItemId } }) => {
        const cartSessionId = await handleCartSession({
          restaurantId,
          tableId
        })
        if (!cartSessionId) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'Your cart session expired. Reload the page and try again.'
          )
        }

        await db
          .delete(cartItemsTable)
          .where(
            and(
              eq(cartItemsTable.id, cartItemId),
              eq(cartItemsTable.cartId, cartSessionId)
            )
          )

        return true
      }
    )
  )
