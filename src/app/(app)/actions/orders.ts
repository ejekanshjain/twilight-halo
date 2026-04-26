'use server'

import { and, asc, count, desc, eq, ilike, inArray, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { salesOrdersTable, salesOrderStatusEnum } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import {
  assertCanOperateRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'

export const getOrdersAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['orderNumber', 'createdAt', 'total']),
      search: z.string().trim().optional(),
      filters: z
        .object({
          status: z.array(z.enum(salesOrderStatusEnum.enumValues)).optional()
        })
        .optional()
    })
  )
  .action(async ({ parsedInput, ctx: { user } }) => {
    const { restaurantId, page, limit, sortBy, sortOrder, search, filters } =
      parsedInput

    await assertMember(restaurantId, user.id)

    const where = and(
      eq(salesOrdersTable.restaurantId, restaurantId),
      search
        ? or(
            ilike(salesOrdersTable.orderNumber, `%${search}%`),
            ilike(salesOrdersTable.customerName, `%${search}%`),
            ilike(salesOrdersTable.customerPhone, `%${search}%`)
          )
        : undefined,
      filters?.status && filters.status.length > 0
        ? inArray(salesOrdersTable.status, filters.status)
        : undefined
    )

    const sortColumn = salesOrdersTable[sortBy || 'createdAt']

    const [orders, total] = await Promise.all([
      db.query.salesOrdersTable.findMany({
        where,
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
        limit,
        offset: (page - 1) * limit,
        orderBy: [
          sortOrder === SortOrderEnum.ASC ? asc(sortColumn) : desc(sortColumn),
          desc(salesOrdersTable.createdAt)
        ]
      }),
      db.select({ count: count() }).from(salesOrdersTable).where(where)
    ])

    return [orders, total[0]?.count || 0] as const
  })

export const updateOrderStatusAction = authActionClient
  .inputSchema(
    z.object({
      orderId: z.string(),
      restaurantId: stringValidation,
      status: z.enum(salesOrderStatusEnum.enumValues)
    })
  )
  .action(
    async ({
      parsedInput: { orderId, restaurantId, status },
      ctx: { user }
    }) => {
      await assertCanOperateRestaurant(restaurantId, user.id)

      const [updated] = await db
        .update(salesOrdersTable)
        .set({ status, updatedAt: new Date() })
        .where(
          and(
            eq(salesOrdersTable.id, orderId),
            eq(salesOrdersTable.restaurantId, restaurantId)
          )
        )
        .returning({ id: salesOrdersTable.id })

      if (!updated) {
        throw new Error('Order not found.')
      }

      return { success: true }
    }
  )
