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
import { db } from '~/db'
import {
  invoiceOrdersTable,
  salesOrderItemsTable,
  salesOrderItemTaxRatesTable,
  salesOrderSourceEnum,
  salesOrdersTable,
  salesOrderStatusEnum
} from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { calculate, type CalcItem } from '~/lib/calculation'
import {
  MAX_FILTER_VALUES,
  MAX_ORDER_ITEM_QUANTITY,
  MAX_ORDER_ITEMS
} from '~/lib/constants'
import { AppError, AppErrorCode } from '~/lib/errors'
import {
  assertCanOperateRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { likeContains } from '~/lib/search'
import { optionalStringValidation, stringValidation } from '~/lib/validations'

type OrderStatus = (typeof salesOrderStatusEnum.enumValues)[number]

/**
 * Terminal order statuses. Once an order reaches one of these, it can no
 * longer be edited or transitioned to another status.
 */
const TERMINAL_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  'completed',
  'cancelled'
])

async function assertNotActivelyInvoiced(
  orderId: string,
  orderNumber?: string
) {
  const active = await db.query.invoiceOrdersTable.findFirst({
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
              ilike(salesOrdersTable.customerPhone, likeContains(search))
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
          with: {
            table: {
              columns: {
                name: true
              }
            },
            items: {
              with: {
                addOns: true,
                discounts: true,
                taxRates: true
              }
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

        if (order.status === status) {
          return { success: true }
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

        return { success: true }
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
          with: {
            table: { columns: { name: true } },
            review: {
              columns: { rating: true, comment: true, createdAt: true }
            },
            items: {
              with: {
                addOns: true,
                discounts: true,
                taxRates: true
              }
            },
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
        .max(MAX_ORDER_ITEMS)
    })
  )
  .action(
    withWideEvent(
      'updateOrderItemsAction',
      async ({
        parsedInput: { orderId, restaurantId, items },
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

          // Delete removed lines first, then recompute every remaining line
          // through the engine with the order's own rounding policy. Summing
          // stored line values is only exact under the `line` policy, so the
          // header always comes from a fresh calculation.
          for (const [itemId, newQty] of updateMap) {
            if (newQty === 0 && orderItems.some(item => item.id === itemId)) {
              await tx
                .delete(salesOrderItemsTable)
                .where(eq(salesOrderItemsTable.id, itemId))
            }
          }

          const remaining = orderItems
            .filter(item => updateMap.get(item.id) !== 0)
            .map(item => ({
              ...item,
              quantity: updateMap.get(item.id) ?? item.quantity
            }))

          const calcItems: (CalcItem & { rowId: string })[] = remaining.map(
            item => ({
              rowId: item.id,
              id: item.id,
              price: item.unitPrice,
              quantity: item.quantity,
              discounts: item.discounts,
              taxCalculationType: item.taxCalculationType,
              taxRates: item.taxRates
            })
          )

          const { overall, itemsWithTotal } = calculate(calcItems, {
            currencyCode: locked.currencyCode,
            taxRounding: locked.taxRounding,
            roundingMode: locked.roundingMode
          })

          for (const calc of itemsWithTotal) {
            await tx
              .update(salesOrderItemsTable)
              .set({
                quantity: calc.quantity,
                subtotal: calc.subtotal,
                totalDiscount: calc.totalDiscount,
                totalTax: calc.totalTax,
                total: calc.total,
                updatedAt: new Date()
              })
              .where(eq(salesOrderItemsTable.id, calc.rowId))

            await tx
              .delete(salesOrderItemTaxRatesTable)
              .where(
                eq(salesOrderItemTaxRatesTable.salesOrderItemId, calc.rowId)
              )
            if (calc.taxComponents.length) {
              await tx.insert(salesOrderItemTaxRatesTable).values(
                calc.taxComponents.map(component => ({
                  ...component,
                  salesOrderItemId: calc.rowId
                }))
              )
            }
          }

          const [header] = await tx
            .update(salesOrdersTable)
            .set({
              itemSubtotal: overall.item.subtotal,
              itemTotalDiscount: overall.item.totalDiscount,
              itemTotalTax: overall.item.totalTax,
              subTotal: overall.item.subtotal,
              totalDiscount: overall.item.totalDiscount,
              totalTax: overall.item.totalTax,
              total: overall.total,
              updatedAt: new Date()
            })
            .where(
              and(
                eq(salesOrdersTable.id, orderId),
                eq(salesOrdersTable.status, locked.status)
              )
            )
            .returning({ id: salesOrdersTable.id })

          if (!header) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              "This order's status changed. Refresh and try again."
            )
          }
        })

        return { success: true }
      }
    )
  )
