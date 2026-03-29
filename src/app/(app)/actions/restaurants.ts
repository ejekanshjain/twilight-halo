'use server'

import { google } from '@ai-sdk/google'
import { createId } from '@paralleldrive/cuid2'
import { generateText, Output } from 'ai'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~/db'
import {
  menuCategoriesTable,
  menuItemsTable,
  restaurantsTable,
  restaurantUsersTable
} from '~/db/schema'
import { authActionClient } from '~/lib/safe-action'

const normalizeCategoryKey = (value: string) => value.trim().toLowerCase()

const slugify = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')

const menuItemInputSchema = z.object({
  name: z.string().trim().min(1, 'Item name is required'),
  type: z.enum(menuItemsTable.type.enumValues),
  category: z.object({
    name: z.string().trim().min(1, 'Category name is required'),
    description: z.string().trim().optional()
  }),
  description: z.string().trim().optional(),
  price: z.number().finite().nonnegative()
})

export const createRestaurantFromOnboarding = authActionClient
  .inputSchema(
    z.object({
      restaurant: z.object({
        name: z.string().trim().min(2, 'Restaurant name is required'),
        slug: z.string().trim().min(2, 'Slug is required'),

        phone: z.string().trim().optional(),
        email: z.string().trim().email().optional(),

        addressLine1: z.string().trim().min(2, 'Address line 1 is required'),
        addressLine2: z.string().trim().optional(),
        city: z.string().trim().min(2, 'City is required'),
        state: z.string().trim().optional(),
        postalCode: z.string().trim().min(2, 'Postal code is required'),
        country: z.string().trim().min(2, 'Country is required'),

        currencyCode: z
          .string()
          .trim()
          .length(3, 'Currency code must be 3 letters'),
        timezone: z.string().trim().min(1, 'Timezone is required')
      }),
      menuItems: z
        .array(menuItemInputSchema)
        .min(1, 'At least 1 menu item is required')
    })
  )
  .action(async ({ parsedInput, ctx: { user } }) => {
    const { restaurant, menuItems } = parsedInput

    const baseSlug = slugify(restaurant.slug || restaurant.name)
    const slugPrefix = baseSlug || `restaurant-${createId().slice(0, 8)}`

    const existing = await db
      .select({ id: restaurantsTable.id })
      .from(restaurantsTable)
      .where(eq(restaurantsTable.slug, slugPrefix))

    const finalSlug = existing.length
      ? `${slugPrefix}-${createId().slice(0, 6)}`
      : slugPrefix

    const created = await db.transaction(async tx => {
      const [insertedRestaurant] = await tx
        .insert(restaurantsTable)
        .values({
          name: restaurant.name,
          slug: finalSlug,

          phone: restaurant.phone || null,
          email: restaurant.email || null,

          addressLine1: restaurant.addressLine1,
          addressLine2: restaurant.addressLine2 || null,
          city: restaurant.city,
          state: restaurant.state || null,
          postalCode: restaurant.postalCode,
          country: restaurant.country,

          currencyCode: restaurant.currencyCode.toUpperCase(),
          timezone: restaurant.timezone,

          ownerId: user.id
        })
        .returning({ id: restaurantsTable.id })

      if (!insertedRestaurant?.id) {
        throw new Error('Failed to create restaurant')
      }

      await tx.insert(restaurantUsersTable).values({
        restaurantId: insertedRestaurant.id,
        userId: user.id,
        role: 'owner'
      })

      const uniqueCategories = new Map<
        string,
        { name: string; description?: string }
      >()

      for (const item of menuItems) {
        const key = normalizeCategoryKey(item.category.name)
        if (!key) continue
        if (!uniqueCategories.has(key)) {
          uniqueCategories.set(key, {
            name: item.category.name.trim(),
            description: item.category.description?.trim() || undefined
          })
        }
      }

      const categoryKeyToId = new Map<string, string>()

      if (uniqueCategories.size) {
        const insertedCategories = await tx
          .insert(menuCategoriesTable)
          .values(
            Array.from(uniqueCategories.entries()).map(
              ([, category], index) => ({
                restaurantId: insertedRestaurant.id,
                name: category.name,
                description: category.description || null,
                sortOrder: index
              })
            )
          )
          .returning({
            id: menuCategoriesTable.id,
            name: menuCategoriesTable.name
          })

        for (const category of insertedCategories) {
          categoryKeyToId.set(normalizeCategoryKey(category.name), category.id)
        }
      }

      await tx.insert(menuItemsTable).values(
        menuItems.map((item, index) => ({
          restaurantId: insertedRestaurant.id,
          name: item.name.trim(),
          type: item.type,
          categoryId:
            categoryKeyToId.get(normalizeCategoryKey(item.category.name)) ||
            null,
          description: item.description?.trim() || null,
          price: String(item.price),
          sortOrder: index,
          status: 'active' as const
        }))
      )

      return insertedRestaurant
    })

    return {
      restaurantId: created.id,
      slug: finalSlug
    }
  })

export const getRestaurants = authActionClient.action(
  async ({ ctx: { user } }) => {
    try {
      const restaurants = await db
        .select({
          id: restaurantsTable.id,
          name: restaurantsTable.name,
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

export const getItemsFromImages = async (formData: FormData) => {
  const images = formData.getAll('images') as File[]

  if (!images.length) {
    return []
  }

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
      'You are a helpful assistant for restaurant owners. You help them identify menu items from images of their menu and respond in a JSON format.',
    messages: [
      {
        role: 'user',
        content: imageData
      }
    ],
    output: Output.object({
      schema: z.object({
        items: z.array(
          z.object({
            name: z.string(),
            type: z.enum(menuItemsTable.type.enumValues),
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
}
