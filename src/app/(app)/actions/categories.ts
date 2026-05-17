'use server'

import { and, asc, count, desc, eq, ilike, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { menuCategoriesTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { assertMenuCategoriesQuota } from '~/lib/plan-limits'
import {
  assertCanManageRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'
import { upsertCategorySchema } from './categories.validation'

export const upsertCategoryAction = authActionClient
  .inputSchema(upsertCategorySchema)
  .action(async ({ parsedInput, ctx: { user } }) => {
    try {
      const { id, ...data } = parsedInput

      await assertCanManageRestaurant(data.restaurantId, user.id)

      if (id) {
        const [updated] = await db
          .update(menuCategoriesTable)
          .set({
            ...data,
            imageUrl: data.imageUrl || null,
            description: data.description || null
          })
          .where(
            and(
              eq(menuCategoriesTable.id, id),
              eq(menuCategoriesTable.restaurantId, data.restaurantId)
            )
          )
          .returning()

        if (!updated) {
          throw new Error('Category not found or failed to update.')
        }

        return updated
      }

      await assertMenuCategoriesQuota(data.restaurantId)

      const [inserted] = await db
        .insert(menuCategoriesTable)
        .values({
          ...data,
          imageUrl: data.imageUrl || null,
          description: data.description || null
        })
        .returning()

      if (!inserted) {
        throw new Error('Failed to create category record.')
      }

      return inserted
    } catch (err: any) {
      console.error('Failed to upsert category:', err)
      throw new Error(
        err.message || 'An unexpected error occurred while saving the category.'
      )
    }
  })

export const deleteCategoryAction = authActionClient
  .inputSchema(
    z.object({ id: stringValidation, restaurantId: stringValidation })
  )
  .action(async ({ parsedInput: { id, restaurantId }, ctx: { user } }) => {
    try {
      await assertCanManageRestaurant(restaurantId, user.id)

      const [deleted] = await db
        .delete(menuCategoriesTable)
        .where(
          and(
            eq(menuCategoriesTable.id, id),
            eq(menuCategoriesTable.restaurantId, restaurantId)
          )
        )
        .returning()

      if (!deleted) {
        throw new Error('Category not found or failed to delete.')
      }

      return deleted
    } catch (err: any) {
      console.error('Failed to delete category:', err)
      throw new Error(
        err.message ||
          'An unexpected error occurred while deleting the category.'
      )
    }
  })

export async function getCategories(restaurantId: string) {
  try {
    const categories = await db
      .select()
      .from(menuCategoriesTable)
      .where(eq(menuCategoriesTable.restaurantId, restaurantId))
      .orderBy(
        asc(menuCategoriesTable.sortOrder),
        asc(menuCategoriesTable.name)
      )

    return categories
  } catch (err) {
    console.error('Database Error: getCategories', err)
    return []
  }
}

export const getCategoriesAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'sortOrder', 'createdAt']),
      search: z.string().trim().optional()
    })
  )
  .action(
    async ({
      parsedInput: { restaurantId, page, limit, sortBy, sortOrder, search },
      ctx: { user }
    }) => {
      await assertMember(restaurantId, user.id)

      const where = and(
        eq(menuCategoriesTable.restaurantId, restaurantId),
        search
          ? or(
              ilike(menuCategoriesTable.name, `%${search}%`),
              ilike(menuCategoriesTable.description, `%${search}%`)
            )
          : undefined
      )

      const sortColumn = menuCategoriesTable[sortBy || 'sortOrder']

      const [results, total] = await Promise.all([
        db.query.menuCategoriesTable.findMany({
          where,
          limit,
          offset: (page - 1) * limit,
          orderBy: [
            sortOrder === SortOrderEnum.ASC
              ? asc(sortColumn)
              : desc(sortColumn),
            asc(menuCategoriesTable.name)
          ]
        }),
        db.select({ count: count() }).from(menuCategoriesTable).where(where)
      ])

      return [results, total[0]?.count || 0] as const
    }
  )

export const getCategoryOptionsAction = authActionClient
  .inputSchema(z.string())
  .action(async ({ parsedInput: restaurantId, ctx: { user } }) => {
    await assertMember(restaurantId, user.id)
    return await getCategories(restaurantId)
  })
