'use server'

import { and, eq } from 'drizzle-orm'
import { db } from '~/db'
import {
  feedbacksTable,
  restaurantUsersTable,
  restaurantsTable
} from '~/db/schema'
import { authActionClient } from '~/lib/safe-action'
import { createFeedbackSchema } from './feedbacks.validation'

export const createFeedbackAction = authActionClient
  .inputSchema(createFeedbackSchema)
  .action(async ({ parsedInput, ctx }) => {
    let restaurantId = parsedInput.restaurantId || null

    if (restaurantId) {
      const membership = await db
        .select({ id: restaurantUsersTable.id })
        .from(restaurantUsersTable)
        .innerJoin(
          restaurantsTable,
          eq(restaurantsTable.id, restaurantUsersTable.restaurantId)
        )
        .where(
          and(
            eq(restaurantUsersTable.restaurantId, restaurantId),
            eq(restaurantUsersTable.userId, ctx.user.id)
          )
        )

      if (!membership[0]) {
        restaurantId = null
      }
    }

    if (restaurantId) {
      const [feedback] = await db
        .insert(feedbacksTable)
        .values({
          userId: ctx.user.id,
          restaurantId,
          rating: parsedInput.rating,
          comment: parsedInput.comment
        })
        .returning()

      return feedback
    }

    return null
  })
