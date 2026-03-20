/**
 * @fileoverview Server actions for managing subscription plans.
 *
 * Provides admin endpoints for querying available plans with pagination,
 * search, sorting, and filtering by status.
 *
 * @module app/(admin)/actions/plans
 */

'use server'

import { and, asc, count, desc, ilike, inArray, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { plansTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { adminActionClient } from '~/lib/safe-action'

/**
 * Fetches paginated subscription plans with filtering and sorting.
 *
 * **Searchable Fields:**
 * - Plan name
 * - Plan code (unique identifier)
 *
 * **Filterable Fields:**
 * - isActive: Active/Inactive status
 *
 * **Sortable Fields:**
 * - name: Plan name
 * - code: Plan code
 * - createdAt: Creation date
 *
 * @returns [plans, totalCount] - Array of plan objects and total count
 */
export const getPlans = adminActionClient
  .inputSchema(
    z.object({
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'code', 'createdAt']),
      search: z.string().trim().optional(),
      filters: z
        .object({
          isActive: z.array(z.boolean()).optional()
        })
        .optional()
    })
  )
  .action(
    async ({
      parsedInput: { page, limit, sortBy, sortOrder, search, filters }
    }) => {
      const where = and(
        search
          ? or(
              ilike(plansTable.name, `%${search}%`),
              ilike(plansTable.code, `%${search}%`)
            )
          : undefined,
        filters?.isActive && filters.isActive.length > 0
          ? inArray(plansTable.isActive, filters.isActive)
          : undefined
      )

      const [results, total] = await Promise.all([
        db.query.plansTable.findMany({
          where,
          limit,
          offset: (page - 1) * limit,
          orderBy: [
            sortOrder === SortOrderEnum.ASC
              ? asc(plansTable[sortBy || 'createdAt'])
              : desc(plansTable[sortBy || 'createdAt'])
          ]
        }),
        db.select({ count: count() }).from(plansTable).where(where)
      ])

      return [results, total[0]?.count || 0] as const
    }
  )
