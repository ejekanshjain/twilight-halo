'use server'

import { eq } from 'drizzle-orm'
import { cache } from 'react'
import { z } from 'zod'
import { db } from '~/db'
import { restaurantsTable } from '~/db/schema'
import { actionClient } from '~/lib/safe-action'
import { resolveImageUrl } from '~/lib/storage'
import { stringValidation } from '~/lib/validations'

const getRestaurantBySlug = actionClient
  .inputSchema(
    z.object({
      slug: stringValidation
    })
  )
  .action(async ({ parsedInput: { slug } }) => {
    try {
      const restaurant = await db.query.restaurantsTable.findFirst({
        where: eq(restaurantsTable.slug, slug),
        columns: {
          id: true,
          name: true,
          slug: true,
          ownerId: true,
          enableOrdering: true,
          enablePayment: true,
          currencyCode: true,
          timezone: true,
          theme: true,
          logoUrl: true
        }
      })

      if (restaurant?.logoUrl)
        restaurant.logoUrl = resolveImageUrl(restaurant.logoUrl)

      return restaurant
    } catch (err) {
      console.error('Actions Error: getRestaurantBySlug', err)
      return null
    }
  })

export const getRestaurantBySlugCached = cache(getRestaurantBySlug)
