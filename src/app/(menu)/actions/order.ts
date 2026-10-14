'use server'

import { createId } from '@paralleldrive/cuid2'
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db, DbTx } from '~/db'
import {
  cartItemsTable,
  guestSessionsTable,
  restaurantsTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  salesOrderChargesTable,
  salesOrdersTable
} from '~/db/schema'
import { AppError, AppErrorCode } from '~/lib/errors'
import { guestContactIssues, guestContactValues } from '~/lib/guest-details'
import { createOrder } from '~/lib/orders'
import { recordWideEvent } from '~/lib/otel'
import { assertOrderQuota, getRestaurantPlanCached } from '~/lib/plan-limits'
import { actionClient, withWideEvent } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'
import {
  buildCartOrder,
  getCartItemsHelper,
  handleCartSession,
  handleGuestSession
} from './lib'
import { checkoutSchema } from './order.validation'

/**
 * Find or open the table's active session inside the order transaction.
 *
 * Locks the open session row so a concurrent close cannot end it after we
 * read it and before the order insert commits. Close takes the same row lock,
 * so the two serialize: either the order lands on a still-open session, or
 * this lookup sees no open row and opens a new one.
 */
async function getOrCreateActiveTableSession(
  tx: DbTx,
  input: {
    restaurantId: string
    tableId: string
    guestSessionId: string
    customerName: string
    customerPhone: string | null
    customerEmail: string | null
  }
) {
  const [existing] = await tx
    .select({
      id: restaurantTableSessionsTable.id,
      guestSessionId: restaurantTableSessionsTable.guestSessionId
    })
    .from(restaurantTableSessionsTable)
    .where(
      and(
        eq(restaurantTableSessionsTable.restaurantId, input.restaurantId),
        eq(restaurantTableSessionsTable.tableId, input.tableId),
        isNull(restaurantTableSessionsTable.endedAt)
      )
    )
    .for('update')
    .limit(1)

  if (existing) {
    if (!existing.guestSessionId) {
      await tx
        .update(restaurantTableSessionsTable)
        .set({
          guestSessionId: input.guestSessionId
        })
        .where(eq(restaurantTableSessionsTable.id, existing.id))
    }

    return existing.id
  }

  const tableSessionId = restaurantTableSessionsTable.id.defaultFn
    ? (restaurantTableSessionsTable.id.defaultFn() as string)
    : createId()

  const [created] = await tx
    .insert(restaurantTableSessionsTable)
    .values({
      id: tableSessionId,
      restaurantId: input.restaurantId,
      tableId: input.tableId,
      guestSessionId: input.guestSessionId,
      customerName: input.customerName,
      customerEmail: input.customerEmail,
      customerPhone: input.customerPhone
    })
    .onConflictDoNothing()
    .returning({
      id: restaurantTableSessionsTable.id
    })

  if (!created) {
    throw new AppError(AppErrorCode.INTERNAL, 'Failed to create table session.')
  }

  return created.id
}

export const createOrderAction = actionClient
  .inputSchema(checkoutSchema)
  .action(
    withWideEvent(
      'createOrderAction',
      async ({
        parsedInput: {
          restaurantId,
          tableId,
          customerName,
          customerPhone,
          customerEmail,
          customerNotes
        }
      }) => {
        const guestSessionId = await handleGuestSession(true)
        const cartId = await handleCartSession({
          restaurantId,
          tableId,
          guestSessionId,
          create: false
        })
        if (!cartId)
          throw new AppError(AppErrorCode.NOT_FOUND, 'Cart session not found.')

        const [restaurant, plan, cartItems, tableExists] = await Promise.all([
          db.query.restaurantsTable.findFirst({
            where: eq(restaurantsTable.id, restaurantId),
            columns: {
              id: true,
              enableOrdering: true,
              currencyCode: true,
              taxRounding: true,
              roundingMode: true,
              guestPhoneMode: true,
              guestEmailMode: true
            }
          }),
          getRestaurantPlanCached(restaurantId),
          getCartItemsHelper(cartId, restaurantId),
          db.query.restaurantTablesTable.findFirst({
            where: and(
              eq(restaurantTablesTable.restaurantId, restaurantId),
              eq(restaurantTablesTable.id, tableId)
            )
          })
        ])

        if (!plan?.enableOrdering || !restaurant?.enableOrdering) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'Ordering is currently disabled for this restaurant.'
          )
        }

        if (!tableExists) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Table not found.')
        }

        // The form checks this too, but the restaurant may have changed its
        // settings since the guest opened checkout.
        const contactIssue = guestContactIssues(restaurant, {
          customerPhone,
          customerEmail
        })[0]
        if (contactIssue) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            `${contactIssue.message} to place your order.`
          )
        }
        const contact = guestContactValues(restaurant, {
          customerPhone,
          customerEmail
        })

        // Saved for the next checkout. A field this restaurant turned off
        // keeps what the guest gave another restaurant.
        await db
          .update(guestSessionsTable)
          .set({
            name: customerName,
            ...(restaurant.guestPhoneMode !== 'off' && {
              phone: contact.phone
            }),
            ...(restaurant.guestEmailMode !== 'off' && { email: contact.email })
          })
          .where(eq(guestSessionsTable.id, guestSessionId))

        // The cart hides a line the guest can no longer order, and they cannot
        // remove it. Drop those lines and place the rest. When none remain,
        // the cart is empty.
        const linesInCart = cartItems ?? []
        const orderable = linesInCart.filter(
          item => !item.error && item.quantity > 0
        )
        const droppedIds = linesInCart
          .filter(item => item.error || item.quantity <= 0)
          .map(item => item.id)

        if (droppedIds.length > 0) {
          await db
            .delete(cartItemsTable)
            .where(
              and(
                eq(cartItemsTable.cartId, cartId),
                inArray(cartItemsTable.id, droppedIds)
              )
            )
        }

        if (!orderable.length) {
          throw new AppError(AppErrorCode.BAD_REQUEST, 'Your cart is empty.')
        }

        await assertOrderQuota(restaurantId)

        // Loaded before the transaction: PGlite has one connection, and the
        // outer client deadlocks inside it.
        const { lines, charges } = await buildCartOrder(restaurantId, orderable)

        const result = await db.transaction(async tx => {
          const sessionId = await getOrCreateActiveTableSession(tx, {
            restaurantId,
            tableId,
            guestSessionId,
            customerName,
            customerEmail: contact.email,
            customerPhone: contact.phone
          })

          const order = await createOrder(tx, {
            restaurantId,
            tableId,
            sessionId,
            cartId,
            guestSessionId,
            source: 'qr',
            customer: {
              name: customerName,
              email: contact.email,
              phone: contact.phone,
              notes: customerNotes
            },
            pricing: {
              currencyCode: restaurant.currencyCode,
              taxRounding: restaurant.taxRounding,
              roundingMode: restaurant.roundingMode
            },
            lines,
            charges
          })

          const [attachedSession] = await tx
            .select({
              endedAt: restaurantTableSessionsTable.endedAt
            })
            .from(restaurantTableSessionsTable)
            .where(eq(restaurantTableSessionsTable.id, sessionId))
            .limit(1)

          if (!attachedSession || attachedSession.endedAt) {
            throw new AppError(
              AppErrorCode.CONFLICT,
              'This table session has ended. Place the order again.'
            )
          }

          await tx
            .delete(cartItemsTable)
            .where(eq(cartItemsTable.cartId, cartId))

          recordWideEvent({
            'order.charge_count': charges.length,
            'order.charge_subtotal': order.chargeSubtotal
          })
          return { id: order.id, orderNumber: order.orderNumber }
        })

        return result
      }
    )
  )

export const getRecentGuestOrdersAction = actionClient
  .inputSchema(
    z.object({ restaurantId: stringValidation, tableId: stringValidation })
  )
  .action(
    withWideEvent(
      'getRecentGuestOrdersAction',
      async ({ parsedInput: { restaurantId, tableId } }) => {
        const activeSession =
          await db.query.restaurantTableSessionsTable.findFirst({
            where: and(
              eq(restaurantTableSessionsTable.restaurantId, restaurantId),
              eq(restaurantTableSessionsTable.tableId, tableId),
              isNull(restaurantTableSessionsTable.endedAt)
            ),
            columns: {
              id: true
            }
          })

        if (!activeSession) return []

        const guestSessionId = await handleGuestSession()

        if (!guestSessionId) return []

        return await db.query.salesOrdersTable.findMany({
          where: and(
            eq(salesOrdersTable.restaurantId, restaurantId),
            eq(salesOrdersTable.guestSessionId, guestSessionId),
            eq(salesOrdersTable.sessionId, activeSession.id)
          ),
          columns: {
            id: true,
            orderNumber: true,
            status: true,
            createdAt: true,
            total: true
          },
          with: {
            items: {
              columns: {
                itemName: true,
                quantity: true
              }
            },
            charges: {
              columns: { name: true, type: true, value: true, amount: true },
              orderBy: [
                asc(salesOrderChargesTable.sortOrder),
                asc(salesOrderChargesTable.id)
              ]
            },
            review: {
              columns: {
                rating: true,
                comment: true
              }
            }
          },
          orderBy: desc(salesOrdersTable.createdAt),
          limit: 100
        })
      }
    )
  )
