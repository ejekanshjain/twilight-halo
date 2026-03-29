'use server'

import { google } from '@ai-sdk/google'
import { generateText, Output } from 'ai'
import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~/db'
import {
  menuItemsTable,
  restaurantsTable,
  restaurantUsersTable
} from '~/db/schema'
import { authActionClient } from '~/lib/safe-action'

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
