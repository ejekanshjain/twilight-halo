'use server'

import { and, asc, count, desc, eq, ilike, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { menuCategoriesTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { assertMenuCategoriesQuota } from '~/lib/plan-limits'
import { authActionClient } from '~/lib/safe-action'
import { upsertCategorySchema } from './categories.validation'

export const upsertCategoryAction = authActionClient
  .inputSchema(upsertCategorySchema)
  .action(async ({ parsedInput }) => {
    try {
      const { id, ...data } = parsedInput

      if (id) {
        const [updated] = await db
          .update(menuCategoriesTable)
          .set({
            ...data,
            imageUrl: data.imageUrl || null,
            description: data.description || null
          })
          .where(eq(menuCategoriesTable.id, id))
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
  .inputSchema(z.string())
  .action(async ({ parsedInput: id }) => {
    try {
      const [deleted] = await db
        .delete(menuCategoriesTable)
        .where(eq(menuCategoriesTable.id, id))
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
      restaurantId: z.string(),
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'sortOrder', 'createdAt']),
      search: z.string().trim().optional()
    })
  )
  .action(
    async ({
      parsedInput: { restaurantId, page, limit, sortBy, sortOrder, search }
    }) => {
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
  .action(async ({ parsedInput: restaurantId }) => {
    return await getCategories(restaurantId)
  })
