'use server'

import { google } from '@ai-sdk/google'
import { generateText, Output } from 'ai'
import { asc, eq } from 'drizzle-orm'
import z from 'zod'
import { db } from '~/db'
import { menuCategoriesTable, menuItemsTable } from '~/db/schema'
import { authActionClient } from '~/lib/safe-action'
import { upsertMenuItemSchema } from './validation'

/**
 * Common action for creating or updating a menu item.
 */
export const upsertMenuItemAction = authActionClient
  .inputSchema(upsertMenuItemSchema)
  .action(async ({ parsedInput }) => {
    try {
      const { id, ...data } = parsedInput

      const menuItemData = {
        ...data,
        price: data.price.toString(),
        compareAtPrice:
          data.compareAtPrice !== undefined
            ? data.compareAtPrice.toString()
            : null,
        categoryId: data.categoryId || null,
        description: data.description || null,
        taxClassId: data.taxClassId || null
      }

      if (id) {
        // Update existing menu item
        const [updated] = await db
          .update(menuItemsTable)
          .set(menuItemData)
          .where(eq(menuItemsTable.id, id))
          .returning()

        if (!updated) {
          throw new Error('Menu item not found or failed to update.')
        }
        return updated
      } else {
        // Create new menu item
        const [inserted] = await db
          .insert(menuItemsTable)
          .values(menuItemData)
          .returning()

        if (!inserted) {
          throw new Error('Failed to create menu item record.')
        }
        return inserted
      }
    } catch (err: any) {
      console.error('Failed to upsert menu item:', err)
      throw new Error(
        err.message ||
          'An unexpected error occurred while saving the menu item.'
      )
    }
  })

export async function getItemsFromImages(formData: FormData) {
  try {
    const images = formData.getAll('images') as File[]
    if (!images.length) return []

    const imageData = []
    for (const image of images) {
      imageData.push({
        type: 'image' as const,
        image: await image.arrayBuffer()
      })
    }

    const result = await generateText({
      model: google('gemini-3.1-flash-lite-preview'),
      system:
        'You are a professional menu digitizer. Extract menu items from the images provided and return them as a structured JSON list.',
      messages: [{ role: 'user', content: imageData }],
      output: Output.object({
        schema: z.object({
          items: z.array(
            z.object({
              name: z.string(),
              type: z.enum(['veg', 'non_veg', 'egg', 'vegan']),
              category: z.object({
                name: z.string(),
                description: z.string().optional()
              }),
              description: z.string().optional(),
              price: z.number()
            })
          )
        })
      })
    })

    return result.output.items
  } catch (err) {
    console.error('Error in getItemsFromImages:', err)
    throw new Error('Failed to extract menu items from the images.')
  }
}

/**
 * Action for deleting a menu item.
 */
export const deleteMenuItemAction = authActionClient
  .inputSchema(z.string())
  .action(async ({ parsedInput: id }) => {
    try {
      const [deleted] = await db
        .delete(menuItemsTable)
        .where(eq(menuItemsTable.id, id))
        .returning()

      if (!deleted) {
        throw new Error('Menu item not found or failed to delete.')
      }
      return deleted
    } catch (err: any) {
      console.error('Failed to delete menu item:', err)
      throw new Error(
        err.message ||
          'An unexpected error occurred while deleting the menu item.'
      )
    }
  })

/**
 * Fetches all menu items for a specific restaurant.
 * Includes category names via a left join.
 */
export const getMenuItemsAction = authActionClient
  .inputSchema(z.string())
  .action(async ({ parsedInput: restaurantId }) => {
    try {
      const items = await db
        .select({
          id: menuItemsTable.id,
          name: menuItemsTable.name,
          price: menuItemsTable.price,
          type: menuItemsTable.type,
          status: menuItemsTable.status,
          sortOrder: menuItemsTable.sortOrder,
          categoryName: menuCategoriesTable.name,
          categoryId: menuItemsTable.categoryId
        })
        .from(menuItemsTable)
        .leftJoin(
          menuCategoriesTable,
          eq(menuItemsTable.categoryId, menuCategoriesTable.id)
        )
        .where(eq(menuItemsTable.restaurantId, restaurantId))
        .orderBy(asc(menuItemsTable.sortOrder))

      return items
    } catch (err) {
      console.error('Actions Error: getMenuItemsAction', err)
      return []
    }
  })
