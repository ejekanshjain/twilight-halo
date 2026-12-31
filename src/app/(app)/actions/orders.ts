'use server'

import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
  or
} from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db, type DbTx } from '~/db'
import {
  invoiceOrdersTable,
  restaurantTableSessionsTable,
  salesOrderChargesTable,
  salesOrderItemsTable,
  salesOrderSourceEnum,
  salesOrdersTable,
  salesOrderStatusEnum
} from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { loadOrderCharges } from '~/lib/charges'
import {
  MAX_CHARGES_PER_RESTAURANT,
  MAX_FILTER_VALUES,
  MAX_ORDER_ITEM_QUANTITY,
  MAX_ORDER_ITEMS
} from '~/lib/constants'
import { AppError, AppErrorCode } from '~/lib/errors'
import {
  orderedOrderItems,
  recalculateOrder,
  withOrderedOrderCharges,
  withOrderedOrderItemRows,
  type StoredOrderCharge
} from '~/lib/orders'
import {
  assertCanOperateRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import {
  PREVIOUS_ORDER_STATUS,
  REVERTIBLE_ORDER_STATUSES
} from '~/lib/sales-order-status'
import { likeContains } from '~/lib/search'
import { optionalStringValidation, stringValidation } from '~/lib/validations'

type OrderStatus = (typeof salesOrderStatusEnum.enumValues)[number]

/**
 * Terminal order statuses. Once an order reaches one of these, it can no
 * longer be edited or moved forward. Only `revertOrderStatusAction` reopens a
 * completed order; nothing reopens a cancelled one.
 */
const TERMINAL_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'completed',
  'cancelled'
])

/**
 * Guest cookie values stored on an order. Anyone holding them can act as that
 * guest on the public menu, so no dashboard or AI tool read returns them.
 */
const withoutGuestCookies = { guestSessionId: false, cartId: false } as const

async function assertNotActivelyInvoiced(
  orderId: string,
  orderNumber?: string,
  client: typeof db | DbTx = db
) {
  const active = await client.query.invoiceOrdersTable.findFirst({
    where: and(
      eq(invoiceOrdersTable.salesOrderId, orderId),
      isNull(invoiceOrdersTable.releasedAt)
    ),
    columns: { id: true }
  })
  if (active) {
    const label = orderNumber ? `Order #${orderNumber}` : 'This order'
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      `${label} is on an active invoice and cannot be changed. Void the invoice first to correct it.`
    )
  }
}

/**
 * The charges an order keeps after staff pick them.
 *
 * Each id is either a registry charge or one of the order's own charge rows,
 * whose registry entry may since have been deleted. A charge the order already
 * carries keeps its snapshot, even if the registry has since changed or turned
 * it off; only a charge new to the order is read from the registry, and must be
 * active. Kept charges stay in their order, and new ones follow.
 */
async function resolveOrderCharges(
  tx: DbTx,
  restaurantId: string,
  existing: readonly StoredOrderCharge[],
  chargeIds: readonly string[]
): Promise<StoredOrderCharge[]> {
  const wanted = new Set(chargeIds)
  const kept = existing.filter(
    charge =>
      wanted.has(charge.id!) ||
      (charge.chargeId !== null && wanted.has(charge.chargeId))
  )
  const keptIds = new Set(
    kept.flatMap(charge => [charge.id!, charge.chargeId ?? ''])
  )
  const added = await loadOrderCharges(tx, restaurantId, {
    chargeIds: [...wanted].filter(id => !keptIds.has(id))
  })
  return [...kept, ...added]
}

/**
 * Allowed forward transitions for the order status state machine.
 * Terminal statuses (`completed`, `cancelled`) have no outgoing transitions.
 */
const ORDER_STATUS_TRANSITIONS: Record<
  OrderStatus,
  ReadonlyArray<OrderStatus>
> = {
  pending: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['completed', 'cancelled'],
  completed: [],
  cancelled: []
}

export const getOrdersAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['orderNumber', 'createdAt', 'total']),
      sessionId: optionalStringValidation,
      search: optionalStringValidation,
      filters: z
        .object({
          status: z
            .array(z.enum(salesOrderStatusEnum.enumValues))
            .max(MAX_FILTER_VALUES)
            .optional(),
          source: z
            .array(z.enum(salesOrderSourceEnum.enumValues))
            .max(MAX_FILTER_VALUES)
            .optional()
        })
        .optional()
    })
  )
  .action(
    withWideEvent('getOrdersAction', async ({ parsedInput, ctx: { user } }) => {
      const {
        restaurantId,
        page,
        limit,
        sortBy,
        sortOrder,
        sessionId,
        search,
        filters
      } = parsedInput

      await assertMember(restaurantId, user.id)

      const where = and(
        eq(salesOrdersTable.restaurantId, restaurantId),
        sessionId ? eq(salesOrdersTable.sessionId, sessionId) : undefined,
        search
          ? or(
              ilike(salesOrdersTable.orderNumber, likeContains(search)),
              ilike(salesOrdersTable.customerName, likeContains(search)),
              ilike(salesOrdersTable.customerPhone, likeContains(search)),
              ilike(salesOrdersTable.customerEmail, likeContains(search))
            )
          : undefined,
        filters?.status && filters.status.length > 0
          ? inArray(salesOrdersTable.status, filters.status)
          : undefined,
        filters?.source && filters.source.length > 0
          ? inArray(salesOrdersTable.source, filters.source)
          : undefined
      )

      const sortColumn = salesOrdersTable[sortBy || 'createdAt']

      const [orders, total] = await Promise.all([
        db.query.salesOrdersTable.findMany({
          where,
          columns: withoutGuestCookies,
          with: {
            table: {
              columns: {
                name: true
              }
            },
            items: {
              with: withOrderedOrderItemRows,
              orderBy: orderedOrderItems
            },
            charges: withOrderedOrderCharges,
            // At most one row: the active invoice that locks the order.
            invoiceOrders: {
              columns: { invoiceId: true },
              where: isNull(invoiceOrdersTable.releasedAt)
            }
          },
          limit,
          offset: (page - 1) * limit,
          orderBy: [
            sortOrder === SortOrderEnum.ASC
              ? asc(sortColumn)
              : desc(sortColumn),
            desc(salesOrdersTable.createdAt)
          ]
        }),
        db.select({ count: count() }).from(salesOrdersTable).where(where)
      ])

      return [orders, total[0]?.count || 0] as const
    })
  )

export const updateOrderStatusAction = authActionClient
  .inputSchema(
    z.object({
      orderId: stringValidation,
      restaurantId: stringValidation,
      status: z.enum(salesOrderStatusEnum.enumValues)
    })
  )
  .action(
    withWideEvent(
      'updateOrderStatusAction',
      async ({
        parsedInput: { orderId, restaurantId, status },
        ctx: { user }
      }) => {
        await assertCanOperateRestaurant(restaurantId, user.id)

        const order = await db.query.salesOrdersTable.findFirst({
          where: and(
            eq(salesOrdersTable.id, orderId),
            eq(salesOrdersTable.restaurantId, restaurantId)
          ),
          columns: { status: true, orderNumber: true }
        })

        if (!order) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Order not found.')
        }

        // Someone else already made this move, so it is not the caller's to undo.
        if (order.status === status) {
          return { success: true, changed: false }
        }

        if (TERMINAL_ORDER_STATUSES.has(order.status)) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            `This order is already ${order.status} and can no longer be updated.`
          )
        }

        if (!ORDER_STATUS_TRANSITIONS[order.status].includes(status)) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            `Cannot change order status from ${order.status} to ${status}.`
          )
        }

        if (status === 'cancelled') {
          await assertNotActivelyInvoiced(orderId, order.orderNumber)
        }

        const [updated] = await db
          .update(salesOrdersTable)
          .set({
            status,
            updatedAt: new Date(),
            ...(status === 'cancelled'
              ? {
                  cancelledAt: new Date(),
                  cancelledByUserId: user.id,
                  cancellationReason: 'Cancelled by staff'
                }
              : {})
          })
          .where(
            and(
              eq(salesOrdersTable.id, orderId),
              eq(salesOrdersTable.restaurantId, restaurantId),
              eq(salesOrdersTable.status, order.status)
            )
          )
          .returning({ id: salesOrdersTable.id })

        if (!updated) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            "This order's status changed. Refresh and try again."
          )
        }

        return { success: true, changed: true }
      }
    )
  )

/**
 * Undoes the last status step of an order that is not on an active invoice.
 * `from` is the status the caller saw, so a stale screen cannot step an order
 * back twice.
 */
export const revertOrderStatusAction = authActionClient
  .inputSchema(
    z.object({
      orderId: stringValidation,
      restaurantId: stringValidation,
      from: z.enum(REVERTIBLE_ORDER_STATUSES)
    })
  )
  .action(
    withWideEvent(
      'revertOrderStatusAction',
      async ({
        parsedInput: { orderId, restaurantId, from },
        ctx: { user }
      }) => {
        await assertCanOperateRestaurant(restaurantId, user.id)

        return db.transaction(async tx => {
          const ownOrder = and(
            eq(salesOrdersTable.id, orderId),
            eq(salesOrdersTable.restaurantId, restaurantId)
          )

          // Lock the session before the order, the same order closing a
          // session uses, so neither can slip past the other's check.
          const [session] = await tx
            .select({ endedAt: restaurantTableSessionsTable.endedAt })
            .from(restaurantTableSessionsTable)
            .where(
              inArray(
                restaurantTableSessionsTable.id,
                tx
                  .select({ id: salesOrdersTable.sessionId })
                  .from(salesOrdersTable)
                  .where(ownOrder)
              )
            )
            .for('update')

          const [order] = await tx
            .select({
              status: salesOrdersTable.status,
              orderNumber: salesOrdersTable.orderNumber
            })
            .from(salesOrdersTable)
            .where(ownOrder)
            .for('update')

          if (!session || !order) {
            throw new AppError(AppErrorCode.NOT_FOUND, 'Order not found.')
          }

          if (order.status !== from) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              `Order #${order.orderNumber} is now ${order.status}, so it did not move back.`
            )
          }

          await assertNotActivelyInvoiced(orderId, order.orderNumber, tx)

          // A closed session has no active orders, so its orders stay final.
          if (session.endedAt) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              `The table session for order #${order.orderNumber} is closed, so its status can no longer change.`
            )
          }

          const status = PREVIOUS_ORDER_STATUS[from]
          await tx
            .update(salesOrdersTable)
            .set({ status, updatedAt: new Date() })
            .where(ownOrder)

          return { status }
        })
      }
    )
  )

export const getOrderByIdAction = authActionClient
  .inputSchema(
    z.object({
      orderId: stringValidation,
      restaurantId: stringValidation
    })
  )
  .action(
    withWideEvent(
      'getOrderByIdAction',
      async ({ parsedInput: { orderId, restaurantId }, ctx: { user } }) => {
        await assertMember(restaurantId, user.id)

        const order = await db.query.salesOrdersTable.findFirst({
          where: and(
            eq(salesOrdersTable.id, orderId),
            eq(salesOrdersTable.restaurantId, restaurantId)
          ),
          columns: withoutGuestCookies,
          with: {
            table: { columns: { name: true } },
            session: { columns: { endedAt: true } },
            review: {
              columns: { rating: true, comment: true, createdAt: true }
            },
            items: {
              with: withOrderedOrderItemRows,
              orderBy: orderedOrderItems
            },
            charges: withOrderedOrderCharges,
            invoiceOrders: {
              columns: {
                id: true,
                invoiceId: true,
                releasedAt: true
              },
              with: {
                invoice: {
                  columns: {
                    id: true,
                    invoiceNumber: true,
                    status: true
                  }
                }
              }
            }
          }
        })

        if (!order)
          throw new AppError(AppErrorCode.NOT_FOUND, 'Order not found.')

        const activeInvoice = order.invoiceOrders.find(
          io => io.releasedAt === null
        )

        return {
          ...order,
          activeInvoice: activeInvoice
            ? {
                id: activeInvoice.invoice.id,
                invoiceNumber: activeInvoice.invoice.invoiceNumber,
                status: activeInvoice.invoice.status
              }
            : null
        }
      }
    )
  )

export const updateOrderItemsAction = authActionClient
  .inputSchema(
    z.object({
      orderId: stringValidation,
      restaurantId: stringValidation,
      items: z
        .array(
          z.object({
            id: stringValidation,
            quantity: z.number().int().min(0).max(MAX_ORDER_ITEM_QUANTITY)
          })
        )
        .min(1)
        .max(MAX_ORDER_ITEMS),
      /**
       * The charges the order keeps, by registry id, or by the order's own
       * charge row id for one whose registry entry was deleted. Leave it out
       * to keep the charges as they are.
       */
      chargeIds: z
        .array(stringValidation)
        .max(MAX_CHARGES_PER_RESTAURANT)
        .optional()
    })
  )
  .action(
    withWideEvent(
      'updateOrderItemsAction',
      async ({
        parsedInput: { orderId, restaurantId, items, chargeIds },
        ctx: { user }
      }) => {
        await assertCanOperateRestaurant(restaurantId, user.id)

        const updateMap = new Map(items.map(i => [i.id, i.quantity]))

        await db.transaction(async tx => {
          const [locked] = await tx
            .select({
              id: salesOrdersTable.id,
              status: salesOrdersTable.status,
              orderNumber: salesOrdersTable.orderNumber,
              currencyCode: salesOrdersTable.currencyCode,
              taxRounding: salesOrdersTable.taxRounding,
              roundingMode: salesOrdersTable.roundingMode
            })
            .from(salesOrdersTable)
            .where(
              and(
                eq(salesOrdersTable.id, orderId),
                eq(salesOrdersTable.restaurantId, restaurantId)
              )
            )
            .for('update')

          if (!locked) {
            throw new AppError(AppErrorCode.NOT_FOUND, 'Order not found.')
          }

          if (TERMINAL_ORDER_STATUSES.has(locked.status)) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              `This order is ${locked.status} and its items can no longer be edited.`
            )
          }

          const activeInvoice = await tx.query.invoiceOrdersTable.findFirst({
            where: and(
              eq(invoiceOrdersTable.salesOrderId, orderId),
              isNull(invoiceOrdersTable.releasedAt)
            ),
            columns: { id: true }
          })
          if (activeInvoice) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              `Order #${locked.orderNumber} is on an active invoice and cannot be changed. Void the invoice first to correct it.`
            )
          }

          const orderItems = await tx.query.salesOrderItemsTable.findMany({
            where: eq(salesOrderItemsTable.salesOrderId, orderId),
            with: { taxRates: true, discounts: true }
          })

          // An id that names no line of this order means the caller is working
          // from a stale copy. Only this order's rows are ever written, so
          // skipping it would be safe but would report a success that did not
          // happen.
          const orderItemIds = new Set(orderItems.map(item => item.id))
          if ([...updateMap.keys()].some(id => !orderItemIds.has(id))) {
            throw new AppError(
              AppErrorCode.NOT_FOUND,
              'One or more items are not on this order. Refresh and try again.'
            )
          }

          const wouldHaveNoItems = orderItems.every(item => {
            const newQty = updateMap.get(item.id)
            return newQty !== undefined && newQty === 0
          })

          if (wouldHaveNoItems) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              'Cannot remove all items from an order.'
            )
          }

          // Delete removed lines first, then reprice what remains through the
          // engine with the order's own rounding policy. Summing stored line
          // values is only exact under the `line` policy, so the header always
          // comes from a fresh calculation.
          const removedIds = orderItems
            .filter(item => updateMap.get(item.id) === 0)
            .map(item => item.id)
          if (removedIds.length) {
            await tx
              .delete(salesOrderItemsTable)
              .where(inArray(salesOrderItemsTable.id, removedIds))
          }

          const lines = orderItems
            .filter(item => updateMap.get(item.id) !== 0)
            .map(item => ({
              ...item,
              quantity: updateMap.get(item.id) ?? item.quantity
            }))

          const existingCharges =
            await tx.query.salesOrderChargesTable.findMany({
              where: eq(salesOrderChargesTable.salesOrderId, orderId),
              ...withOrderedOrderCharges
            })

          await recalculateOrder(
            tx,
            {
              id: orderId,
              status: locked.status,
              pricing: {
                currencyCode: locked.currencyCode,
                taxRounding: locked.taxRounding,
                roundingMode: locked.roundingMode
              }
            },
            {
              lines,
              charges: chargeIds
                ? await resolveOrderCharges(
                    tx,
                    restaurantId,
                    existingCharges,
                    chargeIds
                  )
                : existingCharges
            }
          )
        })

        return { success: true }
      }
    )
  )
