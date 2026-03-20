/**
 * @fileoverview Server actions for managing restaurant data.
 *
 * Provides admin endpoints for querying restaurants with pagination, search,
 * sorting, and filtering. Supports fetching distinct cities and countries.
 *
 * @module app/(admin)/actions/restaurants
 */

'use server'

import {
  and,
  asc,
  count,
  desc,
  ilike,
  inArray,
  isNotNull,
  or
} from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { restaurantsTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { adminActionClient } from '~/lib/safe-action'

/**
 * Fetches paginated restaurants with search, sorting, and filtering.
 *
 * **Searchable Fields:**
 * - Restaurant name
 * - Email address
 * - Slug (unique identifier)
 *
 * **Filterable Fields:**
 * - city: Restaurant city
 * - country: Restaurant country
 * - enableOrdering: Whether ordering is enabled
 * - enablePayment: Whether payment is enabled
 *
 * **Sortable Fields:**
 * - name: Restaurant name
 * - email: Contact email
 * - createdAt: Registration date
 *
 * @returns [restaurants, totalCount] - Array of restaurant objects and total count
 */
export const getRestaurants = adminActionClient
  .inputSchema(
    z.object({
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'email', 'createdAt']),
      search: z.string().trim().optional(),
      filters: z
        .object({
          city: z.array(z.string()).optional(),
          country: z.array(z.string()).optional(),
          enableOrdering: z.array(z.boolean()).optional(),
          enablePayment: z.array(z.boolean()).optional()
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
              ilike(restaurantsTable.name, `%${search}%`),
              ilike(restaurantsTable.email, `%${search}%`),
              ilike(restaurantsTable.slug, `%${search}%`)
            )
          : undefined,
        filters?.city && filters.city.length > 0
          ? inArray(restaurantsTable.city, filters.city)
          : undefined,
        filters?.country && filters.country.length > 0
          ? inArray(restaurantsTable.country, filters.country)
          : undefined,
        filters?.enableOrdering && filters.enableOrdering.length > 0
          ? inArray(restaurantsTable.enableOrdering, filters.enableOrdering)
          : undefined,
        filters?.enablePayment && filters.enablePayment.length > 0
          ? inArray(restaurantsTable.enablePayment, filters.enablePayment)
          : undefined
      )

      const [results, total] = await Promise.all([
        db.query.restaurantsTable.findMany({
          where,
          limit,
          offset: (page - 1) * limit,
          orderBy: [
            sortOrder === SortOrderEnum.ASC
              ? asc(restaurantsTable[sortBy || 'createdAt'])
              : desc(restaurantsTable[sortBy || 'createdAt'])
          ]
        }),
        db.select({ count: count() }).from(restaurantsTable).where(where)
      ])

      return [results, total[0]?.count || 0] as const
    }
  )

/**
 * Returns distinct city values from all restaurants.
 *
 * Used to populate city filter dropdown in restaurant management UI.
 *
 * @param {Object} input - Query parameters
 * @param {string} [input.search] - Filter cities by search text
 * @param {number} [input.limit] - Maximum results (default 20)
 * @param {number} [input.page] - Page number (default 1)
 * @returns [cities] - Array of distinct city objects with city property
 */
export const getDistinctCities = adminActionClient
  .inputSchema(
    z.object({
      search: z.string().trim().optional(),
      ...getPaginationSchema(20)
    })
  )
  .action(async ({ parsedInput: { search, limit } }) => {
    const where = and(
      isNotNull(restaurantsTable.city),
      search ? ilike(restaurantsTable.city, `%${search}%`) : undefined
    )

    const rows = await db
      .selectDistinct({ city: restaurantsTable.city })
      .from(restaurantsTable)
      .where(where)
      .orderBy(asc(restaurantsTable.city))
      .limit(limit)

    return rows
      .filter(r => r.city !== null)
      .map(r => ({
        value: r.city!,
        label: r.city!
      }))
  })

export const getDistinctCountries = adminActionClient
  .inputSchema(
    z.object({
      search: z.string().trim().optional(),
      ...getPaginationSchema(20)
    })
  )
  .action(async ({ parsedInput: { search, limit } }) => {
    const where = and(
      isNotNull(restaurantsTable.country),
      search ? ilike(restaurantsTable.country, `%${search}%`) : undefined
    )

    const rows = await db
      .selectDistinct({ country: restaurantsTable.country })
      .from(restaurantsTable)
      .where(where)
      .orderBy(asc(restaurantsTable.country))
      .limit(limit)

    return rows
      .filter(r => r.country !== null)
      .map(r => ({
        value: r.country!,
        label: r.country!
      }))
  })
