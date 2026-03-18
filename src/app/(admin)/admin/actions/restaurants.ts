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
