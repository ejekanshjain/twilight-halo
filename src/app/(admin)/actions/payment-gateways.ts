/**
 * @fileoverview Server actions for managing payment gateway integrations.
 *
 * Provides admin endpoints for querying global payment gateway configurations.
 * Fetches platform-wide gateways (not restaurant-specific).
 *
 * @module app/(admin)/actions/payment-gateways
 */

'use server'

import { and, asc, count, desc, ilike, inArray, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { paymentGatewaysTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { adminActionClient } from '~/lib/safe-action'

/**
 * Fetches paginated payment gateways with filtering and sorting.
 *
 * Only returns platform-wide gateways (restaurantId is null).
 *
 * **Searchable Fields:**
 * - Gateway name
 *
 * **Filterable Fields:**
 * - isActive: Active/Inactive status
 * - integration: Integration provider (Stripe, Razorpay, Test)
 *
 * **Sortable Fields:**
 * - name: Gateway name
 * - createdAt: Creation date
 * - integration: Payment provider
 *
 * @returns [gateways, totalCount] - Array of payment gateway objects and total count
 */
export const getPaymentGateways = adminActionClient
  .inputSchema(
    z.object({
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'createdAt', 'integration']),
      search: z.string().trim().optional(),
      filters: z
        .object({
          isActive: z.array(z.boolean()).optional(),
          integration: z.array(z.string()).optional()
        })
        .optional()
    })
  )
  .action(
    async ({
      parsedInput: { page, limit, sortBy, sortOrder, search, filters }
    }) => {
      const where = and(
        isNull(paymentGatewaysTable.restaurantId),
        search ? ilike(paymentGatewaysTable.name, `%${search}%`) : undefined,
        filters?.isActive && filters.isActive.length > 0
          ? inArray(paymentGatewaysTable.isActive, filters.isActive)
          : undefined,
        filters?.integration && filters.integration.length > 0
          ? inArray(
              paymentGatewaysTable.integration,
              filters.integration as any
            )
          : undefined
      )

      const [results, total] = await Promise.all([
        db.query.paymentGatewaysTable.findMany({
          where,
          limit,
          offset: (page - 1) * limit,
          orderBy: [
            sortOrder === SortOrderEnum.ASC
              ? asc(paymentGatewaysTable[sortBy || 'createdAt'])
              : desc(paymentGatewaysTable[sortBy || 'createdAt'])
          ]
        }),
        db.select({ count: count() }).from(paymentGatewaysTable).where(where)
      ])

      return [results, total[0]?.count || 0] as const
    }
  )
