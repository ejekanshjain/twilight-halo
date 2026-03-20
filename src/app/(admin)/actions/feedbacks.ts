/**
 * @fileoverview Server actions for managing customer feedback and ratings.
 *
 * Provides admin endpoints for querying and filtering user feedback submissions.
 * Supports pagination, sorting, searching, and filtering by rating.
 *
 * @module app/(admin)/actions/feedbacks
 */

'use server'

import { and, asc, count, desc, eq, ilike, inArray, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { feedbacksTable, usersTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { adminActionClient } from '~/lib/safe-action'

/**
 * Fetches paginated feedback with optional search, sorting, and filtering.
 *
 * **Searchable Fields:**
 * - Feedback comment text
 * - User email
 * - User name
 *
 * **Filterable Fields:**
 * - rating: Star rating (1-5)
 *
 * **Sortable Fields:**
 * - createdAt: Submission date
 * - rating: Star rating
 *
 * @returns [feedbacks, totalCount] - Array of feedback objects and total count
 */
export const getFeedbacks = adminActionClient
  .inputSchema(
    z.object({
      ...getPaginationSchema(),
      ...getSortSchema(['createdAt', 'rating']),
      search: z.string().trim().optional(),
      filters: z
        .object({
          rating: z.array(z.string()).optional() // will pass as string from frontend dropdown, need to parse to integer for db
        })
        .optional()
    })
  )
  .action(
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
          userEmail: usersTable.email,
          userName: usersTable.name
        })
        .from(feedbacksTable)
        .leftJoin(usersTable, eq(feedbacksTable.userId, usersTable.id))

      const ratingFilters = filters?.rating
        ?.map(r => parseInt(r, 10))
        .filter(r => !isNaN(r))

      const where = and(
        search
          ? or(
              ilike(feedbacksTable.comment, `%${search}%`),
              ilike(usersTable.email, `%${search}%`),
              ilike(usersTable.name, `%${search}%`)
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
          .where(where)
      ])

      return [results, total[0]?.count || 0] as const
    }
  )
