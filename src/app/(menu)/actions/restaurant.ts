'use server'

import { eq } from 'drizzle-orm'
import { cache } from 'react'
import { z } from 'zod'
import { db } from '~/db'
import { restaurantsTable } from '~/db/schema'
import { actionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'

const getRestaurantBySlug = actionClient
  .inputSchema(
    z.object({
      slug: stringValidation
    })
  )
  .action(async ({ parsedInput: { slug } }) => {
    return await db.query.restaurantsTable.findFirst({
      where: eq(restaurantsTable.slug, slug)
    })
  })

export const getRestaurantBySlugCached = cache(getRestaurantBySlug)
