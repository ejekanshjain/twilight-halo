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
import { MAX_FILTER_VALUES } from '~/lib/constants'
import { getCountry, isCountryCode } from '~/lib/country'
import { AppError, AppErrorCode } from '~/lib/errors'
import { activePlanAssignmentWhere } from '~/lib/plan-assignments'
import { adminActionClient, withWideEvent } from '~/lib/safe-action'
import { likeContains } from '~/lib/search'
import { optionalStringValidation, stringValidation } from '~/lib/validations'

export const getRestaurants = adminActionClient
  .inputSchema(
    z.object({
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'email', 'createdAt']),
      search: optionalStringValidation,
      filters: z
        .object({
          city: z.array(z.string()).max(MAX_FILTER_VALUES).optional(),
          country: z.array(z.string()).max(MAX_FILTER_VALUES).optional(),
          enableOrdering: z
            .array(z.boolean())
            .max(MAX_FILTER_VALUES)
            .optional(),
          enablePayment: z.array(z.boolean()).max(MAX_FILTER_VALUES).optional()
        })
        .optional()
    })
  )
  .action(
    withWideEvent(
      'getRestaurants',
      async ({
        parsedInput: { page, limit, sortBy, sortOrder, search, filters }
      }) => {
        const where = and(
          search
            ? or(
                ilike(restaurantsTable.name, likeContains(search)),
                ilike(restaurantsTable.email, likeContains(search)),
                ilike(restaurantsTable.slug, likeContains(search))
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
            with: {
              subscriptions: {
                where: activePlanAssignmentWhere(),
                orderBy: [desc(subscriptionsTable.startedAt)],
                limit: 1,
                columns: {},
                with: {
                  plan: {
                    columns: {
                      id: true,
                      name: true,
                      code: true
                    }
                  }
                }
              }
            },
            orderBy: [
              sortOrder === SortOrderEnum.ASC
                ? asc(restaurantsTable[sortBy || 'createdAt'])
                : desc(restaurantsTable[sortBy || 'createdAt'])
            ]
          }),
          db.select({ count: count() }).from(restaurantsTable).where(where)
        ])

        return [
          results.map(({ subscriptions, ...restaurant }) => ({
            ...restaurant,
            plan: subscriptions[0]?.plan ?? null
          })),
          total[0]?.count || 0
        ] as const
      }
    )
  )

export const getDistinctCities = adminActionClient
  .inputSchema(
    z.object({
      search: optionalStringValidation,
      ...getPaginationSchema(20)
    })
  )
  .action(
    withWideEvent(
      'getDistinctCities',
      async ({ parsedInput: { search, limit } }) => {
        const where = and(
          isNotNull(restaurantsTable.city),
          search
            ? ilike(restaurantsTable.city, likeContains(search))
            : undefined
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
      }
    )
  )

export const getAssignablePlans = adminActionClient.action(
  withWideEvent('getAssignablePlans', async () => {
    return await db.query.plansTable.findMany({
      where: and(eq(plansTable.isActive, true), eq(plansTable.trial, false)),
      columns: {
        id: true,
        name: true,
        code: true
      },
      orderBy: [asc(plansTable.sortOrder), asc(plansTable.name)]
    })
  })
)

export const assignRestaurantPlan = adminActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      planId: stringValidation.nullable()
    })
  )
  .action(
    withWideEvent(
      'assignRestaurantPlan',
      async ({ parsedInput: { restaurantId, planId } }) => {
        if (planId) {
          const plan = await db.query.plansTable.findFirst({
            where: and(
              eq(plansTable.id, planId),
              eq(plansTable.isActive, true),
              eq(plansTable.trial, false)
            ),
            columns: { id: true }
          })

          if (!plan) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              'The selected plan is not available for assignment.'
            )
          }
        }

        return await db.transaction(async tx => {
          const [restaurant] = await tx
            .select({ id: restaurantsTable.id })
            .from(restaurantsTable)
            .where(eq(restaurantsTable.id, restaurantId))
            .for('update')
            .limit(1)

          if (!restaurant) {
            throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
          }

          const currentAssignment = await tx.query.subscriptionsTable.findFirst(
            {
              where: and(
                eq(subscriptionsTable.restaurantId, restaurantId),
                activePlanAssignmentWhere()
              ),
              orderBy: [desc(subscriptionsTable.startedAt)],
              columns: { planId: true }
            }
          )

          if ((currentAssignment?.planId ?? null) === planId) {
            return { id: restaurant.id }
          }

          const endsAt = new Date()

          await tx
            .update(subscriptionsTable)
            .set({ endsAt: endsAt })
            .where(
              and(
                eq(subscriptionsTable.restaurantId, restaurantId),
                activePlanAssignmentWhere(endsAt)
              )
            )

          if (planId) {
            await tx.insert(subscriptionsTable).values({
              restaurantId,
              planId,
              startedAt: endsAt
            })
          }

          return { id: restaurant.id }
        })
      }
    )
  )

export const getDistinctCountries = adminActionClient
  .inputSchema(
    z.object({
      search: optionalStringValidation,
      ...getPaginationSchema(20)
    })
  )
  .action(
    withWideEvent(
      'getDistinctCountries',
      async ({ parsedInput: { search, limit } }) => {
        const where = and(
          isNotNull(restaurantsTable.country),
          search
            ? ilike(restaurantsTable.country, likeContains(search))
            : undefined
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
            label: isCountryCode(r.country!)
              ? getCountry(r.country!).name
              : r.country!
          }))
      }
    )
  )
