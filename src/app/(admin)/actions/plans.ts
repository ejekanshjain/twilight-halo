'use server'

import { and, asc, count, desc, ilike, inArray, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { plansTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { MAX_FILTER_VALUES } from '~/lib/constants'
import { adminActionClient, withWideEvent } from '~/lib/safe-action'
import { likeContains } from '~/lib/search'
import { optionalStringValidation } from '~/lib/validations'

export const getPlans = adminActionClient
  .inputSchema(
    z.object({
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'code', 'createdAt']),
      search: optionalStringValidation,
      filters: z
        .object({
          isActive: z.array(z.boolean()).max(MAX_FILTER_VALUES).optional()
        })
        .optional()
    })
  )
  .action(
    withWideEvent(
      'getPlans',
      async ({
        parsedInput: { page, limit, sortBy, sortOrder, search, filters }
      }) => {
        const where = and(
          search
            ? or(
                ilike(plansTable.name, likeContains(search)),
                ilike(plansTable.code, likeContains(search))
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
  )
