/**
 * @fileoverview Server actions for managing user subscriptions.
 *
 * Provides admin endpoints for querying subscriptions with pagination,
 * search, sorting, and filtering. Includes helper action for distinct statuses.
 *
 * @module app/(admin)/actions/subscriptions
 */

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
import { plansTable, subscriptionsTable, usersTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { adminActionClient } from '~/lib/safe-action'

/**
 * Fetches paginated subscriptions with user and plan information.
 *
 * **Searchable Fields:**
 * - User email
 * - User name
 * - Plan name
 *
 * **Filterable Fields:**
 * - status: Subscription status (active, canceled, expired, etc.)
 *
 * **Sortable Fields:**
 * - status: Subscription status
 * - createdAt: Subscription creation date
 * - currentPeriodStart: Billing period start
 * - currentPeriodEnd: Billing period end (renewal/expiry date)
 *
 * @returns [subscriptions, totalCount] - Array of subscription objects with user/plan details and total count
 */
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
          userId: subscriptionsTable.userId,
          status: subscriptionsTable.status,
          currentPeriodStart: subscriptionsTable.currentPeriodStart,
          currentPeriodEnd: subscriptionsTable.currentPeriodEnd,
          cancelAtPeriodEnd: subscriptionsTable.cancelAtPeriodEnd,
          createdAt: subscriptionsTable.createdAt,
          userEmail: usersTable.email,
          userName: usersTable.name,
          planName: plansTable.name
        })
        .from(subscriptionsTable)
        .leftJoin(usersTable, eq(subscriptionsTable.userId, usersTable.id))
        .leftJoin(plansTable, eq(subscriptionsTable.planId, plansTable.id))

      const where = and(
        search
          ? or(
              ilike(usersTable.email, `%${search}%`),
              ilike(usersTable.name, `%${search}%`),
              ilike(plansTable.name, `%${search}%`)
            )
          : undefined,
        filters?.status && filters.status.length > 0
          ? inArray(subscriptionsTable.status, filters.status)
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
          .leftJoin(usersTable, eq(subscriptionsTable.userId, usersTable.id))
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
