'use server'

import { and, eq } from 'drizzle-orm'
import { cache } from 'react'
import { db } from '~/db'
import {
  menuCategoriesTable,
  menuItemsTable,
  restaurantsTable,
  restaurantTablesTable,
  restaurantUsersTable
} from '~/db/schema'
import {
  assertMenuItemQuota,
  assertRestaurantQuota,
  getUserActivePlanCached,
  planRequired
} from '~/lib/plan-limits'
import { authActionClient } from '~/lib/safe-action'
import { setupIndiaTaxConfig } from '~/lib/setup-india-tax-config'
import { stringValidation } from '~/lib/validations'
import { upsertRestaurantWithMenuSchema } from './restaurants.validation'

export const upsertRestaurantAction = authActionClient
  .inputSchema(upsertRestaurantWithMenuSchema)
  .action(async ({ parsedInput, ctx }) => {
    try {
      const { id, menuItems, ...data } = parsedInput
      const { slug } = data

      const existing = await db.query.restaurantsTable.findFirst({
        where: (table, { eq, and, ne }) =>
          id
            ? and(eq(table.slug, slug), ne(table.id, id))
            : eq(table.slug, slug)
      })

      if (existing) {
        throw new Error('A restaurant with this slug already exists.')
      }

      if (!id) {
        const plan = await getUserActivePlanCached(ctx.user.id)
        planRequired(plan)

        await assertRestaurantQuota(ctx.user.id)

        const tableCount = parsedInput.numberOfTables
        if (tableCount > plan.maxTablesPerRestaurant) {
          throw new Error(
            `Your ${plan.name} plan allows up to ${plan.maxTablesPerRestaurant} tables per restaurant.`
          )
        }

        if (menuItems && menuItems.length > plan.maxMenuItems) {
          throw new Error(
            `Your ${plan.name} plan allows up to ${plan.maxMenuItems} menu items per restaurant.`
          )
        }
        if (menuItems && menuItems.length > 0) {
          const uniqueCategoryNames = [
            ...new Set(menuItems.map(item => item.category.name.trim()))
          ]

          const categoryLimit = Math.ceil(plan.maxMenuItems / 4)
          if (uniqueCategoryNames.length > categoryLimit) {
            throw new Error(
              `Your ${plan.name} plan allows up to ${categoryLimit} categories per restaurant.`
            )
          }
        }
      } else if (menuItems && menuItems.length > 0) {
        await assertMenuItemQuota(id, menuItems.length)
      }

      const result = await db.transaction(async tx => {
        let restaurantId = id
        let restaurantRecord

        let taxClassId: string | undefined

        if (id) {
          const [updated] = await tx
            .update(restaurantsTable)
            .set({ ...data })
            .where(eq(restaurantsTable.id, id))
            .returning()
          restaurantRecord = updated
        } else {
          const [inserted] = await tx
            .insert(restaurantsTable)
            .values({
              ...data,
              ownerId: ctx.user.id
            })
            .returning()

          if (!inserted) throw new Error('Failed to create restaurant record')
          restaurantId = inserted.id
          restaurantRecord = inserted

          if (inserted.country === 'India') {
            const { GST5Id } = await setupIndiaTaxConfig(tx, restaurantId)
            taxClassId = GST5Id as string
          }

          await tx.insert(restaurantUsersTable).values({
            restaurantId: inserted.id,
            userId: ctx.user.id,
            role: 'owner'
          })

          const tableCount = parsedInput.numberOfTables || 10
          if (tableCount > 0) {
            const tableInserts = Array.from({ length: tableCount }, (_, i) => ({
              restaurantId: inserted.id,
              name: `Table ${i + 1}`,
              slug: `table-${i + 1}`,
              capacity: 4,
              isActive: true
            }))
            await tx.insert(restaurantTablesTable).values(tableInserts)
          }
        }

        if (!restaurantId) throw new Error('Failed to save restaurant record')

        if (menuItems && menuItems.length > 0) {
          const categoriesMap = new Map<string, string>()
          const uniqueCategoryNames = [
            ...new Set(menuItems.map(item => item.category.name.trim()))
          ]

          for (const catName of uniqueCategoryNames) {
            const [catRecord] = await tx
              .insert(menuCategoriesTable)
              .values({
                restaurantId,
                name: catName,
                sortOrder: 0
              })
              .onConflictDoUpdate({
                target: [
                  menuCategoriesTable.restaurantId,
                  menuCategoriesTable.name
                ],
                set: { name: catName }
              })
              .returning()

            if (catRecord) {
              categoriesMap.set(catName, catRecord.id)
            }
          }

          await tx.insert(menuItemsTable).values(
            menuItems.map((item, index) => ({
              restaurantId,
              name: item.name,
              type: item.type,
              price: item.price.toString(),
              description: item.description || null,
              categoryId: categoriesMap.get(item.category.name.trim()) || null,
              sortOrder: index,
              status: 'active' as const,
              isAvailable: true,
              isTaxable: !!taxClassId,
              taxClassId
            }))
          )
        }

        return restaurantRecord
      })

      return result
    } catch (err: any) {
      console.error('Failed to upsert restaurant:', err)
      throw new Error(
        err.message ||
          'An unexpected error occurred while saving the restaurant.'
      )
    }
  })

export const getRestaurants = authActionClient.action(
  async ({ ctx: { user } }) => {
    try {
      const restaurants = await db
        .select({
          id: restaurantsTable.id,
          name: restaurantsTable.name,
          slug: restaurantsTable.slug,
          role: restaurantUsersTable.role
        })
        .from(restaurantsTable)
        .innerJoin(
          restaurantUsersTable,
          eq(restaurantsTable.id, restaurantUsersTable.restaurantId)
        )
        .where(eq(restaurantUsersTable.userId, user.id))
        .orderBy(restaurantsTable.name)
      return restaurants
    } catch (err) {
      console.error('Actions Error: getRestaurants', err)
      return null
    }
  }
)

export const getRestaurantsCached = cache(getRestaurants)

export const getRestaurantById = authActionClient
  .inputSchema(stringValidation)
  .action(async ({ parsedInput: restaurantId, ctx: { user } }) => {
    try {
      const restaurants = await db
        .select({
          id: restaurantsTable.id,
          name: restaurantsTable.name,
          slug: restaurantsTable.slug,
          role: restaurantUsersTable.role,
          currencyCode: restaurantsTable.currencyCode,
          timezone: restaurantsTable.timezone
        })
        .from(restaurantsTable)
        .innerJoin(
          restaurantUsersTable,
          eq(restaurantsTable.id, restaurantUsersTable.restaurantId)
        )
        .where(
          and(
            eq(restaurantUsersTable.userId, user.id),
            eq(restaurantsTable.id, restaurantId)
          )
        )
        .orderBy(restaurantsTable.name)
      return restaurants[0]
    } catch (err) {
      console.error('Actions Error: getRestaurantById', err)
      return null
    }
  })

export const getRestaurantByIdCached = cache(getRestaurantById)
