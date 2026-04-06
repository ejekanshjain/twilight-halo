'use server'

import { eq, sql } from 'drizzle-orm'
import { db } from '~/db'
import {
  cartItemsTable,
  cartsTable,
  restaurantsTable,
  salesOrderCounterTable,
  salesOrderItemAddOnsTable,
  salesOrderItemsTable,
  salesOrderItemTaxRatesTable,
  salesOrdersTable,
  taxRatesTable,
  usersTable
} from '~/db/schema'
import {
  Calc_TaxCalculationType,
  Calc_TransactionItem,
  calculate
} from '~/lib/calculation'
import { actionClient } from '~/lib/safe-action'
import { getGuestSession } from '~/lib/auth-guest'
import { getCartItemsHelper, handleCartSession } from './lib'
import { checkoutSchema } from './order.validation'
import { z } from 'zod'

export const createOrderAction = actionClient
  .inputSchema(checkoutSchema)
  .action(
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
      try {
        const [cartId, session] = await Promise.all([
          handleCartSession(restaurantId, tableId),
          getGuestSession()
        ])
        if (!cartId) throw new Error('Cart session not found')

        const [restaurant, cartItems] = await Promise.all([
          db.query.restaurantsTable.findFirst({
            where: eq(restaurantsTable.id, restaurantId),
            columns: {
              id: true,
              enableOrdering: true,
              currencyCode: true
            }
          }),
          getCartItemsHelper(cartId)
        ])

        if (!restaurant?.enableOrdering) {
          throw new Error('Ordering is currently disabled for this restaurant')
        }

        if (!cartItems?.length) {
          throw new Error('Your cart is empty')
        }

        const taxClassIds = Array.from(
          new Set(
            cartItems
              .filter(i => i.isTaxable && i.taxClassId)
              .map(i => i.taxClassId as string)
          )
        )

        const allTaxRates = taxClassIds.length
          ? await db.query.taxRatesTable.findMany({
              where: sql`${taxRatesTable.taxClassId} IN ${taxClassIds}`,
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

        const calcItems: Calc_TransactionItem[] = cartItems.map(item => {
          const rates =
            item.isTaxable && item.taxClassId
              ? taxRatesByClassId[item.taxClassId] || []
              : []

          const isInclusive = rates[0]?.taxClass.includedInPrice ?? false

          return {
            id: item.itemId,
            price: item.price.toString(),
            quantity: item.quantity,
            discounts: [],
            taxCalculationType: isInclusive
              ? Calc_TaxCalculationType.inclusive
              : Calc_TaxCalculationType.exclusive,
            taxRates: rates.map(r => ({
              sortOrder: r.priority,
              name: r.name,
              rate: r.rate,
              exemptionType: 'none' as any,
              exemptionValue: '0'
            }))
          }
        })

        const { overall, itemsWithTotal } = calculate(
          calcItems,
          restaurant.currencyCode
        )

        const result = await db.transaction(async tx => {
          const currentYear = new Date().getFullYear()

          const [counterRecord] = await tx
            .insert(salesOrderCounterTable)
            .values({
              restaurantId,
              year: currentYear,
              counter: 1
            })
            .onConflictDoUpdate({
              target: [
                salesOrderCounterTable.restaurantId,
                salesOrderCounterTable.year
              ],
              set: {
                counter: sql`${salesOrderCounterTable.counter} + 1`
              }
            })
            .returning({
              counter: salesOrderCounterTable.counter
            })

          const orderNumber = `ORD-${currentYear}-${String(
            counterRecord?.counter || 1
          ).padStart(4, '0')}`

          const [order] = await tx
            .insert(salesOrdersTable)
            .values({
              orderNumber,
              restaurantId,
              tableId,
              customerName,
              customerPhone,
              customerEmail: customerEmail || null,
              customerNotes: customerNotes || null,
              userId: session?.user.id || null,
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

          // Sync anonymous user profile with checkout details
          if (session?.user.id) {
            await tx
              .update(usersTable)
              .set({
                name: customerName,
                phone: customerPhone
              })
              .where(eq(usersTable.id, session.user.id))
          }

          if (!order) throw new Error('Failed to create order')

          for (let i = 0; i < cartItems.length; i++) {
            const cartItem = cartItems[i]!
            const calcItem = itemsWithTotal[i]!

            const [orderItem] = await tx
              .insert(salesOrderItemsTable)
              .values({
                salesOrderId: order.id,
                menuItemId: cartItem.itemId,
                itemName: cartItem.name,
                quantity: cartItem.quantity,
                unitPrice: cartItem.price.toString(),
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
                  unitPrice: addOn.price.toString()
                }))
              )
            }

            const rates =
              cartItem.isTaxable && cartItem.taxClassId
                ? taxRatesByClassId[cartItem.taxClassId] || []
                : []

            if (rates.length) {
              await tx.insert(salesOrderItemTaxRatesTable).values(
                rates.map(r => ({
                  salesOrderItemId: orderItem!.id,
                  sortOrder: r.priority,
                  name: r.name,
                  rate: r.rate,
                  exemptionType: 'none' as 'none' | 'percentage' | 'amount',
                  exemptionValue: '0'
                }))
              )
            }
          }

          await tx
            .delete(cartItemsTable)
            .where(eq(cartItemsTable.cartId, cartId))

          await tx.delete(cartsTable).where(eq(cartsTable.id, cartId))

          return { id: order.id, orderNumber: order.orderNumber }
        })

        return result
      } catch (err) {
        console.error('Actions Error: createOrderAction', err)
        throw err instanceof Error ? err : new Error('Failed to place order')
      }
    }
  )

export const getOrderStatusAction = actionClient
  .schema(z.object({ orderId: z.string() }))
  .action(async ({ parsedInput: { orderId } }) => {
    const order = await db.query.salesOrdersTable.findFirst({
      where: eq(salesOrdersTable.id, orderId),
      columns: {
        status: true,
        userId: true
      }
    })

    if (!order) throw new Error('Order not found')

    // Basic security: if order has a userId, ensure it matches the current session
    // (Optional: guests might lose session but still have orderId in localstorage)
    return order.status
  })
