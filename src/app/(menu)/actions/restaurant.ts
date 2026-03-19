'use server'

import { and, eq, gt } from 'drizzle-orm'
import { cache } from 'react'
import { z } from 'zod'
import { db } from '~/db'
import { restaurantsTable, subscriptionsTable } from '~/db/schema'
import { actionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'

const getRestaurantBySlug = actionClient
  .inputSchema(
    z.object({
      slug: stringValidation
    })
  )
  .action(async ({ parsedInput: { slug } }) => {
    try {
      return await db.query.restaurantsTable.findFirst({
        where: eq(restaurantsTable.slug, slug)
      })
    } catch (err) {
      console.error('Actions Error: getRestaurantBySlug', err)
      return null
    }
  })

export const getRestaurantBySlugCached = cache(getRestaurantBySlug)

const getCurrentPlan = actionClient
  .inputSchema(
    z.object({
      userId: stringValidation
    })
  )
  .action(async ({ parsedInput: { userId } }) => {
    const sub = await db.query.subscriptionsTable.findFirst({
      where: and(
        eq(subscriptionsTable.userId, userId),
        eq(subscriptionsTable.status, 'active'),
        gt(subscriptionsTable.currentPeriodEnd, new Date())
      ),
      with: {
        plan: true
      }
    })

    return sub?.plan
  })

export const getCurrentPlanCached = cache(getCurrentPlan)
