import 'server-only'

import { and, eq, inArray } from 'drizzle-orm'
import { db } from '~/db'
import { restaurantsTable, restaurantUsersTable } from '~/db/schema'
import { AppError, AppErrorCode } from '~/lib/errors'
import {
  assertAiToolsEnabled,
  getRestaurantPlanCached
} from '~/lib/plan-limits'
import { assertCanManageRestaurant } from '~/lib/restaurant-access'

/**
 * Restaurants an AI tool can read for `userId`: those where the user is an
 * owner or admin and the current plan includes AI tool access.
 */
export async function listAiToolRestaurants(userId: string) {
  const rows = await db
    .select({
      id: restaurantsTable.id,
      name: restaurantsTable.name,
      role: restaurantUsersTable.role,
      country: restaurantsTable.country,
      currencyCode: restaurantsTable.currencyCode,
      timezone: restaurantsTable.timezone
    })
    .from(restaurantsTable)
    .innerJoin(
      restaurantUsersTable,
      eq(restaurantsTable.id, restaurantUsersTable.restaurantId)
    )
    .where(
      and(
        eq(restaurantUsersTable.userId, userId),
        inArray(restaurantUsersTable.role, ['owner', 'admin'])
      )
    )
    .orderBy(restaurantsTable.name)

  const plans = await Promise.all(
    rows.map(row => getRestaurantPlanCached(row.id))
  )
  return rows.flatMap((row, i) => {
    const plan = plans[i]
    return plan?.enableAiTools ? [{ ...row, plan: plan.name }] : []
  })
}

/**
 * Assert an AI tool acting for `userId` may read the restaurant, and return
 * the restaurant's time zone for date ranges.
 */
export async function assertAiToolAccess(restaurantId: string, userId: string) {
  await assertCanManageRestaurant(restaurantId, userId)
  await assertAiToolsEnabled(restaurantId)

  const restaurant = await db.query.restaurantsTable.findFirst({
    where: eq(restaurantsTable.id, restaurantId),
    columns: { timezone: true }
  })
  if (!restaurant) {
    throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
  }
  return { timeZone: restaurant.timezone }
}
