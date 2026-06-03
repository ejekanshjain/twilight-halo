'use server'

import { and, eq } from 'drizzle-orm'
import { db } from '~/db'
import { orderReviewsTable, salesOrdersTable } from '~/db/schema'
import { actionClient } from '~/lib/safe-action'
import { handleGuestSession } from './lib'
import { submitReviewSchema } from './review.validation'

export const submitOrderReviewAction = actionClient
  .inputSchema(submitReviewSchema)
  .action(async ({ parsedInput: { orderId, rating, comment } }) => {
    const guestSessionId = await handleGuestSession()
    if (!guestSessionId) {
      throw new Error('We could not verify your session. Please reload.')
    }

    const order = await db.query.salesOrdersTable.findFirst({
      where: and(
        eq(salesOrdersTable.id, orderId),
        eq(salesOrdersTable.guestSessionId, guestSessionId)
      ),
      columns: { id: true, status: true, restaurantId: true }
    })

    if (!order) {
      throw new Error('Order not found.')
    }

    if (order.status !== 'completed') {
      throw new Error('You can only review an order once it is completed.')
    }

    const trimmedComment = comment?.trim() ? comment.trim() : null

    await db
      .insert(orderReviewsTable)
      .values({
        salesOrderId: order.id,
        restaurantId: order.restaurantId,
        guestSessionId,
        rating,
        comment: trimmedComment
      })
      .onConflictDoUpdate({
        target: orderReviewsTable.salesOrderId,
        set: { rating, comment: trimmedComment }
      })

    return { rating, comment: trimmedComment }
  })
