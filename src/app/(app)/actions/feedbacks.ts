'use server'

import { db } from '~/db'
import { feedbacksTable } from '~/db/schema'
import { assertMember } from '~/lib/restaurant-access'
import { authActionClient } from '~/lib/safe-action'
import { createFeedbackSchema } from './feedbacks.validation'

export const createFeedbackAction = authActionClient
  .inputSchema(createFeedbackSchema)
  .action(async ({ parsedInput, ctx }) => {
    const restaurantId = parsedInput.restaurantId || null

    if (!restaurantId) return null

    await assertMember(restaurantId, ctx.user.id)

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
  })
