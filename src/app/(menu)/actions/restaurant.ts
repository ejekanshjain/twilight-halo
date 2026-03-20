/**
 * @fileoverview Server actions for restaurant data retrieval.
 *
 * Provides cached queries to fetch restaurant details by slug and
 * retrieve the current active subscription plan for a user.
 * Results are cached at the request level using React cache().
 *
 * @module app/(menu)/actions/restaurant
 */

'use server'

import { and, eq, gt } from 'drizzle-orm'
import { cache } from 'react'
import { z } from 'zod'
import { db } from '~/db'
import { restaurantsTable, subscriptionsTable } from '~/db/schema'
import { actionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'

/**
 * Fetches restaurant information by its slug.
 *
 * Used to load restaurant details for menu display.
 * Results cached per request.
 *
 * @param {Object} input - Action input
 * @param {string} input.slug - Restaurant URL slug
 * @returns Restaurant object or null if not found
 */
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

/**
 * Fetches the current active subscription plan for a user.
 *
 * Returns the plan if user has an active subscription with period end in the future.
 * Results cached per request.
 *
 * @param {Object} input - Action input
 * @param {string} input.userId - User ID to get plan for
 * @returns Active plan object or null if no active subscription
 */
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
