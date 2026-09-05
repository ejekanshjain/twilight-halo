'use server'

import { eq } from 'drizzle-orm'
import { cache } from 'react'
import { z } from 'zod'
import { db } from '~/db'
import { restaurantsTable } from '~/db/schema'
import { actionClient, withWideEvent } from '~/lib/safe-action'
import { resolveImageUrl } from '~/lib/storage'
import { stringValidation } from '~/lib/validations'

const getRestaurantBySlug = actionClient
  .inputSchema(
    z.object({
      slug: stringValidation
    })
  )
  .action(
    withWideEvent('getRestaurantBySlug', async ({ parsedInput: { slug } }) => {
      const restaurant = await db.query.restaurantsTable.findFirst({
        where: eq(restaurantsTable.slug, slug),
        columns: {
          id: true,
          name: true,
          slug: true,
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
    })
  )

export const getRestaurantBySlugCached = cache(getRestaurantBySlug)
