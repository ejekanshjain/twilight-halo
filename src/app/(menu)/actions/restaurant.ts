'use server'

import { and, asc, eq } from 'drizzle-orm'
import { cache } from 'react'
import { z } from 'zod'
import { db } from '~/db'
import { restaurantChargesTable, restaurantsTable } from '~/db/schema'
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
          guestPhoneMode: true,
          guestEmailMode: true,
          currencyCode: true,
          timezone: true,
          theme: true,
          logoUrl: true
        },
        with: {
          // What every guest order adds, so the menu can say so before the
          // guest orders. Charges staff add by hand stay private.
          charges: {
            where: and(
              eq(restaurantChargesTable.isActive, true),
              eq(restaurantChargesTable.autoApplyQr, true)
            ),
            columns: { name: true, type: true, value: true, apply: true },
            with: { taxClass: { columns: { includedInPrice: true } } },
            orderBy: [
              asc(restaurantChargesTable.sortOrder),
              asc(restaurantChargesTable.name),
              asc(restaurantChargesTable.id)
            ]
          }
        }
      })

      if (restaurant?.logoUrl)
        restaurant.logoUrl = resolveImageUrl(restaurant.logoUrl)

      return restaurant
    })
  )

export const getRestaurantBySlugCached = cache(getRestaurantBySlug)
