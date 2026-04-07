'use server'

import { asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~/db'
import { menuCategoriesTable } from '~/db/schema'
import { authActionClient } from '~/lib/safe-action'
import { upsertCategorySchema } from './validation'

/**
 * Common action for creating or updating a menu category.
 */
export const upsertCategoryAction = authActionClient
  .inputSchema(upsertCategorySchema)
  .action(async ({ parsedInput }) => {
    try {
      const { id, ...data } = parsedInput

      if (id) {
        // Update existing category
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
      } else {
        // Create new category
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
      }
    } catch (err: any) {
      console.error('Failed to upsert category:', err)
      throw new Error(
        err.message || 'An unexpected error occurred while saving the category.'
      )
    }
  })

/**
 * Action for deleting a menu category.
 */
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

/**
 * Fetches all menu categories for a specific restaurant.
 * Used internally by Server Components and the 'getCategoriesAction'.
 */
export async function getCategories(restaurantId: string) {
  try {
    const categories = await db
      .select()
      .from(menuCategoriesTable)
      .where(eq(menuCategoriesTable.restaurantId, restaurantId))
      .orderBy(asc(menuCategoriesTable.sortOrder))

    return categories
  } catch (err) {
    console.error('Database Error: getCategories', err)
    return []
  }
}

/**
 * Action for fetching categories (Client use).
 */
export const getCategoriesAction = authActionClient
  .inputSchema(z.string())
  .action(async ({ parsedInput: restaurantId }) => {
    return await getCategories(restaurantId)
  })
