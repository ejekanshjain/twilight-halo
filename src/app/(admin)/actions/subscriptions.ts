'use server'

import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  or
} from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { plansTable, restaurantsTable, subscriptionsTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { adminActionClient } from '~/lib/safe-action'

export const getSubscriptions = adminActionClient
  .inputSchema(
    z.object({
      ...getPaginationSchema(),
      ...getSortSchema([
        'status',
        'createdAt',
        'currentPeriodStart',
        'currentPeriodEnd'
      ]),
      search: z.string().trim().optional(),
      filters: z
        .object({
          status: z.array(z.string()).optional()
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
          id: subscriptionsTable.id,
          restaurantId: subscriptionsTable.restaurantId,
          status: subscriptionsTable.status,
          currentPeriodStart: subscriptionsTable.currentPeriodStart,
          currentPeriodEnd: subscriptionsTable.currentPeriodEnd,
          cancelAtPeriodEnd: subscriptionsTable.cancelAtPeriodEnd,
          createdAt: subscriptionsTable.createdAt,
          restaurantName: restaurantsTable.name,
          planName: plansTable.name
        })
        .from(subscriptionsTable)
        .leftJoin(
          restaurantsTable,
          eq(subscriptionsTable.restaurantId, restaurantsTable.id)
        )
        .leftJoin(plansTable, eq(subscriptionsTable.planId, plansTable.id))

      const where = and(
        search
          ? or(
              ilike(restaurantsTable.name, `%${search}%`),
              ilike(plansTable.name, `%${search}%`)
            )
          : undefined,
        filters?.status && filters.status.length > 0
          ? inArray(subscriptionsTable.status, filters.status as any[])
          : undefined
      )

      const [results, total] = await Promise.all([
        query
          .where(where)
          .limit(limit)
          .offset((page - 1) * limit)
          .orderBy(
            sortOrder === SortOrderEnum.ASC
              ? asc(subscriptionsTable[sortBy || 'createdAt'])
              : desc(subscriptionsTable[sortBy || 'createdAt'])
          ),
        db
          .select({ count: count() })
          .from(subscriptionsTable)
          .leftJoin(
            restaurantsTable,
            eq(subscriptionsTable.restaurantId, restaurantsTable.id)
          )
          .leftJoin(plansTable, eq(subscriptionsTable.planId, plansTable.id))
          .where(where)
      ])

      return [results, total[0]?.count || 0] as const
    }
  )

export const getDistinctSubscriptionStatuses = adminActionClient
  .inputSchema(
    z.object({
      search: z.string().trim().optional(),
      ...getPaginationSchema(20)
    })
  )
  .action(async ({ parsedInput: { search, limit } }) => {
    const where = and(
      isNotNull(subscriptionsTable.status),
      search ? ilike(subscriptionsTable.status, `%${search}%`) : undefined
    )

    const rows = await db
      .selectDistinct({ status: subscriptionsTable.status })
      .from(subscriptionsTable)
      .where(where)
      .orderBy(asc(subscriptionsTable.status))
      .limit(limit)

    return rows
      .filter(r => r.status !== null)
      .map(r => ({
        value: r.status!,
        label:
          r.status!.charAt(0).toUpperCase() +
          r.status!.slice(1).replace('_', ' ')
      }))
  })
