'use server'

import { createId } from '@paralleldrive/cuid2'
import { and, desc, eq, inArray, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db, DbTx } from '~/db'
import {
  cartItemsTable,
  guestSessionsTable,
  restaurantsTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  salesOrderItemAddOnsTable,
  salesOrderItemsTable,
  salesOrderItemTaxRatesTable,
  salesOrdersTable,
  taxRatesTable
} from '~/db/schema'
import { calculate, type CalcItem } from '~/lib/calculation'
import { AppError, AppErrorCode } from '~/lib/errors'
import { assertOrderQuota, getRestaurantPlanCached } from '~/lib/plan-limits'
import { actionClient, withWideEvent } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'
import {
  getCartItemsHelper,
  handleCartSession,
  handleGuestSession
} from './lib'
import { checkoutSchema } from './order.validation'

/**
 * Find or open the table's active session inside the order transaction.
 *
 * Locks the open session row so a concurrent close cannot end it after we
 * read it and before the order insert commits. Close takes the same row lock,
 * so the two serialize: either the order lands on a still-open session, or
 * this lookup sees no open row and opens a new one.
 */
async function getOrCreateActiveTableSession(
  tx: DbTx,
  input: {
    restaurantId: string
    tableId: string
    guestSessionId: string
    customerName: string
    customerPhone?: string
    customerEmail?: string
  }
) {
  const [existing] = await tx
    .select({
      id: restaurantTableSessionsTable.id,
      guestSessionId: restaurantTableSessionsTable.guestSessionId
    })
    .from(restaurantTableSessionsTable)
    .where(
      and(
        eq(restaurantTableSessionsTable.restaurantId, input.restaurantId),
        eq(restaurantTableSessionsTable.tableId, input.tableId),
        isNull(restaurantTableSessionsTable.endedAt)
      )
    )
    .for('update')
    .limit(1)

  if (existing) {
    if (!existing.guestSessionId) {
      await tx
        .update(restaurantTableSessionsTable)
        .set({
          guestSessionId: input.guestSessionId
        })
        .where(eq(restaurantTableSessionsTable.id, existing.id))
    }

    return existing.id
  }

  const tableSessionId = restaurantTableSessionsTable.id.defaultFn
    ? (restaurantTableSessionsTable.id.defaultFn() as string)
    : createId()

  const [created] = await tx
    .insert(restaurantTableSessionsTable)
    .values({
      id: tableSessionId,
      restaurantId: input.restaurantId,
      tableId: input.tableId,
      guestSessionId: input.guestSessionId,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      customerPhone: input.customerPhone
    })
    .onConflictDoNothing()
    .returning({
      id: restaurantTableSessionsTable.id
    })

  if (!created) {
    throw new AppError(AppErrorCode.INTERNAL, 'Failed to create table session.')
  }

  return created.id
}

export const createOrderAction = actionClient
  .inputSchema(checkoutSchema)
  .action(
    withWideEvent(
      'createOrderAction',
      async ({
        parsedInput: {
          restaurantId,
          tableId,
          customerName,
          customerPhone,
          customerEmail,
          customerNotes
        }
      }) => {
        const guestSessionId = await handleGuestSession(true)
        const cartId = await handleCartSession({
          restaurantId,
          tableId,
          guestSessionId,
          create: false
        })
        if (!cartId)
          throw new AppError(AppErrorCode.NOT_FOUND, 'Cart session not found.')

        const [restaurant, plan, cartItems, , tableExists] = await Promise.all([
          db.query.restaurantsTable.findFirst({
            where: eq(restaurantsTable.id, restaurantId),
            columns: {
              id: true,
              enableOrdering: true,
              currencyCode: true,
              taxRounding: true,
              roundingMode: true
            }
          }),
          getRestaurantPlanCached(restaurantId),
          getCartItemsHelper(cartId, restaurantId),
          db
            .update(guestSessionsTable)
            .set({
              name: customerName,
              phone: customerPhone,
              email: customerEmail
            })
            .where(eq(guestSessionsTable.id, guestSessionId)),
          db.query.restaurantTablesTable.findFirst({
            where: and(
              eq(restaurantTablesTable.restaurantId, restaurantId),
              eq(restaurantTablesTable.id, tableId)
            )
          })
        ])

        if (!plan?.enableOrdering || !restaurant?.enableOrdering) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'Ordering is currently disabled for this restaurant.'
          )
        }

        if (!tableExists) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Table not found.')
        }

        if (!cartItems?.length) {
          throw new AppError(AppErrorCode.BAD_REQUEST, 'Your cart is empty.')
        }

        if (cartItems.some(item => item.error)) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'Some items in your cart are unavailable or mis-configured. Please review your cart before placing the order.'
          )
        }

        await assertOrderQuota(restaurantId)

        const taxClassIds = Array.from(
          new Set(
            cartItems
              .filter(i => i.isTaxable && i.taxClassId)
              .map(i => i.taxClassId as string)
          )
        )

        const allTaxRates = taxClassIds.length
          ? await db.query.taxRatesTable.findMany({
              where: inArray(taxRatesTable.taxClassId, taxClassIds),
              with: {
                taxClass: true
              }
            })
          : []

        const taxRatesByClassId = allTaxRates.reduce(
          (acc, rate) => {
            if (!acc[rate.taxClassId]) acc[rate.taxClassId] = []
            acc[rate.taxClassId]!.push(rate)
            return acc
          },
          {} as Record<string, typeof allTaxRates>
        )

        const calcItems: CalcItem[] = cartItems.map(item => {
          const rates =
            item.isTaxable && item.taxClassId
              ? taxRatesByClassId[item.taxClassId] || []
              : []

          const isInclusive = rates[0]?.taxClass.includedInPrice ?? false

          return {
            id: item.itemId,
            price: item.priceWithAddOns,
            quantity: item.quantity,
            discounts: [],
            taxCalculationType: isInclusive ? 'inclusive' : 'exclusive',
            taxRates: rates.map(r => ({
              sortOrder: r.priority,
              name: r.name,
              rate: r.rate,
              exemptionType: 'none' as const,
              exemptionValue: '0'
            }))
          }
        })

        // Prices are validated at the currency scale by the engine, so a
        // mis-scaled menu or add-on price fails here instead of persisting.
        const { overall, itemsWithTotal } = calculate(calcItems, {
          currencyCode: restaurant.currencyCode,
          taxRounding: restaurant.taxRounding,
          roundingMode: restaurant.roundingMode
        })

        const result = await db.transaction(async tx => {
          const sessionId = await getOrCreateActiveTableSession(tx, {
            restaurantId,
            tableId,
            guestSessionId,
            customerName,
            customerEmail,
            customerPhone
          })

          const [order] = await tx
            .insert(salesOrdersTable)
            .values({
              restaurantId,
              tableId,
              sessionId,
              cartId,
              guestSessionId,
              source: 'qr',
              customerName,
              customerPhone,
              customerEmail,
              customerNotes,
              currencyCode: restaurant.currencyCode,
              taxRounding: restaurant.taxRounding,
              roundingMode: restaurant.roundingMode,
              itemSubtotal: overall.item.subtotal,
              itemTotalDiscount: overall.item.totalDiscount,
              itemTotalTax: overall.item.totalTax,
              subTotal: overall.item.subtotal,
              totalDiscount: overall.item.totalDiscount,
              totalTax: overall.item.totalTax,
              total: overall.total
            })
            .returning({
              id: salesOrdersTable.id,
              orderNumber: salesOrdersTable.orderNumber
            })

          if (!order) {
            throw new AppError(AppErrorCode.INTERNAL, 'Failed to create order.')
          }

          const [attachedSession] = await tx
            .select({
              endedAt: restaurantTableSessionsTable.endedAt
            })
            .from(restaurantTableSessionsTable)
            .where(eq(restaurantTableSessionsTable.id, sessionId))
            .limit(1)

          if (!attachedSession || attachedSession.endedAt) {
            throw new AppError(
              AppErrorCode.CONFLICT,
              'This table session has ended. Place the order again.'
            )
          }

          for (let i = 0; i < cartItems.length; i++) {
            const cartItem = cartItems[i]
            const calcItem = itemsWithTotal[i]

            if (!calcItem || !cartItem) {
              throw new AppError(
                AppErrorCode.BAD_REQUEST,
                'Calculation error: Mismatch between cart items and calculated items'
              )
            }

            const [orderItem] = await tx
              .insert(salesOrderItemsTable)
              .values({
                salesOrderId: order.id,
                menuItemId: cartItem.itemId,
                itemName: cartItem.name,
                categoryName: cartItem.categoryName ?? null,
                quantity: cartItem.quantity,
                unitPrice: cartItem.priceWithAddOns,
                isTaxable: cartItem.isTaxable,
                taxClassId: cartItem.taxClassId,
                taxCalculationType: calcItem.taxCalculationType,
                subtotal: calcItem.subtotal,
                totalDiscount: calcItem.totalDiscount,
                totalTax: calcItem.totalTax,
                total: calcItem.total
              })
              .returning({
                id: salesOrderItemsTable.id
              })

            if (cartItem.addOns?.length) {
              await tx.insert(salesOrderItemAddOnsTable).values(
                cartItem.addOns.map(addOn => ({
                  salesOrderItemId: orderItem!.id,
                  addOnId: addOn.addOnId,
                  addOnName: addOn.name,
                  unitPrice: addOn.price
                }))
              )
            }

            if (calcItem.taxComponents.length) {
              await tx.insert(salesOrderItemTaxRatesTable).values(
                calcItem.taxComponents.map(component => ({
                  ...component,
                  salesOrderItemId: orderItem!.id
                }))
              )
            }
          }

          await tx
            .delete(cartItemsTable)
            .where(eq(cartItemsTable.cartId, cartId))

          return { id: order.id, orderNumber: order.orderNumber }
        })

        return result
      }
    )
  )

export const getRecentGuestOrdersAction = actionClient
  .inputSchema(
    z.object({ restaurantId: stringValidation, tableId: stringValidation })
  )
  .action(
    withWideEvent(
      'getRecentGuestOrdersAction',
      async ({ parsedInput: { restaurantId, tableId } }) => {
        const activeSession =
          await db.query.restaurantTableSessionsTable.findFirst({
            where: and(
              eq(restaurantTableSessionsTable.restaurantId, restaurantId),
              eq(restaurantTableSessionsTable.tableId, tableId),
              isNull(restaurantTableSessionsTable.endedAt)
            ),
            columns: {
              id: true
            }
          })

        if (!activeSession) return []

        const guestSessionId = await handleGuestSession()

        if (!guestSessionId) return []

        return await db.query.salesOrdersTable.findMany({
          where: and(
            eq(salesOrdersTable.restaurantId, restaurantId),
            eq(salesOrdersTable.guestSessionId, guestSessionId),
            eq(salesOrdersTable.sessionId, activeSession.id)
          ),
          columns: {
            id: true,
            orderNumber: true,
            status: true,
            createdAt: true,
            total: true
          },
          with: {
            items: {
              columns: {
                itemName: true,
                quantity: true
              }
            },
            review: {
              columns: {
                rating: true,
                comment: true
              }
            }
          },
          orderBy: desc(salesOrdersTable.createdAt),
          limit: 100
        })
      }
    )
  )
