'use server'

import { db } from '~/db'
import { feedbacksTable } from '~/db/schema'
import { AppError, AppErrorCode } from '~/lib/errors'
import { assertMember } from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { createFeedbackSchema } from './feedbacks.validation'

export const createFeedbackAction = authActionClient
  .inputSchema(createFeedbackSchema)
  .action(
    withWideEvent('createFeedbackAction', async ({ parsedInput, ctx }) => {
      const restaurantId = parsedInput.restaurantId || null

      if (!restaurantId) {
        throw new AppError(
          AppErrorCode.BAD_REQUEST,
          'Select a restaurant before submitting feedback.'
        )
      }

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
  )
