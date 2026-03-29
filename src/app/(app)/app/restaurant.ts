'use server'

import { eq } from 'drizzle-orm'
import { db } from '~/db'
import { restaurantsTable, restaurantUsersTable } from '~/db/schema'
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
