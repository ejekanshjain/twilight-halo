'use server'

import { desc, eq } from 'drizzle-orm'
import { db } from '~/db'
import { salesOrdersTable, salesOrderStatusEnum } from '~/db/schema'
import { authActionClient, actionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'
import { z } from 'zod'

export const getOrdersAction = authActionClient
  .inputSchema(stringValidation)
  .action(async ({ parsedInput: restaurantId }) => {
    try {
      const orders = await db.query.salesOrdersTable.findMany({
        where: eq(salesOrdersTable.restaurantId, restaurantId),
        with: {
          table: {
            columns: {
              name: true
            }
          },
          items: {
            with: {
              addOns: true,
              discounts: true,
              taxRates: true
            }
          }
        },
        orderBy: desc(salesOrdersTable.createdAt)
      })

      return orders
    } catch (err) {
      console.error('Actions Error: getOrdersAction', err)
      throw new Error('Failed to fetch orders')
    }
  })

export const updateOrderStatusAction = authActionClient
  .schema(
    z.object({
      orderId: z.string(),
      status: z.enum(salesOrderStatusEnum.enumValues)
    })
  )
  .action(async ({ parsedInput: { orderId, status } }) => {
    await db
      .update(salesOrdersTable)
      .set({ status, updatedAt: new Date() })
      .where(eq(salesOrdersTable.id, orderId))

    return { success: true }
  })

export const getOrderStatusAction = actionClient
  .schema(z.object({ orderId: z.string() }))
  .action(async ({ parsedInput: { orderId } }) => {
    const order = await db.query.salesOrdersTable.findFirst({
      where: eq(salesOrdersTable.id, orderId),
      columns: {
        status: true
      }
    })

    if (!order) throw new Error('Order not found')
    return order.status
  })
