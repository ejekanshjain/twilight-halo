'use server'

import { and, asc, count, desc, eq, ilike, inArray, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { feedbacksTable, restaurantsTable, usersTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { MAX_FILTER_VALUES } from '~/lib/constants'
import { adminActionClient, withWideEvent } from '~/lib/safe-action'
import { likeContains } from '~/lib/search'
import { optionalStringValidation } from '~/lib/validations'

export const getFeedbacks = adminActionClient
  .inputSchema(
    z.object({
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
      'getFeedbacks',
      async ({
        parsedInput: { page, limit, sortBy, sortOrder, search, filters }
      }) => {
        const query = db
          .select({
            id: feedbacksTable.id,
            rating: feedbacksTable.rating,
            comment: feedbacksTable.comment,
            createdAt: feedbacksTable.createdAt,
            userId: feedbacksTable.userId,
            restaurantId: feedbacksTable.restaurantId,
            userEmail: usersTable.email,
            userName: usersTable.name,
            restaurantName: restaurantsTable.name
          })
          .from(feedbacksTable)
          .leftJoin(usersTable, eq(feedbacksTable.userId, usersTable.id))
          .leftJoin(
            restaurantsTable,
            eq(feedbacksTable.restaurantId, restaurantsTable.id)
          )

        const ratingFilters = filters?.rating
          ?.map(r => parseInt(r, 10))
          .filter(r => !isNaN(r))

        const where = and(
          search
            ? or(
                ilike(feedbacksTable.comment, likeContains(search)),
                ilike(usersTable.email, likeContains(search)),
                ilike(usersTable.name, likeContains(search)),
                ilike(restaurantsTable.name, likeContains(search))
              )
            : undefined,
          ratingFilters && ratingFilters.length > 0
            ? inArray(feedbacksTable.rating, ratingFilters)
            : undefined
        )

        const [results, total] = await Promise.all([
          query
            .where(where)
            .limit(limit)
            .offset((page - 1) * limit)
            .orderBy(
              sortOrder === SortOrderEnum.ASC
                ? asc(feedbacksTable[sortBy || 'createdAt'])
                : desc(feedbacksTable[sortBy || 'createdAt'])
            ),
          db
            .select({ count: count() })
            .from(feedbacksTable)
            .leftJoin(usersTable, eq(feedbacksTable.userId, usersTable.id))
            .leftJoin(
              restaurantsTable,
              eq(feedbacksTable.restaurantId, restaurantsTable.id)
            )
            .where(where)
        ])

        return [results, total[0]?.count || 0] as const
      }
    )
  )
