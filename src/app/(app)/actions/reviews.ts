'use server'

import { and, asc, count, desc, eq, ilike, inArray, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { orderReviewsTable, salesOrdersTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { MAX_FILTER_VALUES } from '~/lib/constants'
import { assertCanManageRestaurant } from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { likeContains } from '~/lib/search'
import { optionalStringValidation, stringValidation } from '~/lib/validations'

export const getReviews = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['createdAt', 'rating']),
      search: optionalStringValidation,
      filters: z
        .object({
          rating: z.array(z.string()).max(MAX_FILTER_VALUES).optional()
        })
        .optional()
    })
  )
  .action(
    withWideEvent(
      'getReviews',
      async ({
        parsedInput: {
          restaurantId,
          page,
          limit,
          sortBy,
          sortOrder,
          search,
          filters
        },
        ctx
      }) => {
        await assertCanManageRestaurant(restaurantId, ctx.user.id)

        const ratingFilters = filters?.rating
          ?.map(r => parseInt(r, 10))
          .filter(r => !isNaN(r))

        const where = and(
          eq(orderReviewsTable.restaurantId, restaurantId),
          search
            ? or(
                ilike(orderReviewsTable.comment, likeContains(search)),
                ilike(salesOrdersTable.orderNumber, likeContains(search)),
                ilike(salesOrdersTable.customerName, likeContains(search))
              )
            : undefined,
          ratingFilters && ratingFilters.length > 0
            ? inArray(orderReviewsTable.rating, ratingFilters)
            : undefined
        )

        const [results, total] = await Promise.all([
          db
            .select({
              id: orderReviewsTable.id,
              rating: orderReviewsTable.rating,
              comment: orderReviewsTable.comment,
              createdAt: orderReviewsTable.createdAt,
              salesOrderId: orderReviewsTable.salesOrderId,
              orderNumber: salesOrdersTable.orderNumber,
              customerName: salesOrdersTable.customerName
            })
            .from(orderReviewsTable)
            .leftJoin(
              salesOrdersTable,
              eq(orderReviewsTable.salesOrderId, salesOrdersTable.id)
            )
            .where(where)
            .limit(limit)
            .offset((page - 1) * limit)
            .orderBy(
              sortOrder === SortOrderEnum.ASC
                ? asc(orderReviewsTable[sortBy || 'createdAt'])
                : desc(orderReviewsTable[sortBy || 'createdAt'])
            ),
          db
            .select({ count: count() })
            .from(orderReviewsTable)
            .leftJoin(
              salesOrdersTable,
              eq(orderReviewsTable.salesOrderId, salesOrdersTable.id)
            )
            .where(where)
        ])

        return [results, total[0]?.count || 0] as const
      }
    )
  )
