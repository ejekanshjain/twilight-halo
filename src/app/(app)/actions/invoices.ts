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
  notExists,
  or,
  sql,
  type SQLWrapper
} from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db, type DbTx } from '~/db'
import {
  invoiceOrdersTable,
  invoicesTable,
  invoiceTaxSummaryTable,
  paymentsTable,
  restaurantsTable,
  restaurantTableSessionsTable,
  salesOrdersTable
} from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { currencyDigits } from '~/lib/currency'
import { AppError, AppErrorCode } from '~/lib/errors'
import {
  computeInvoiceTotals,
  createInvoiceFromOrders,
  customerKey,
  deriveBalanceDue,
  lockInvoice,
  lockInvoiceThenPayment,
  orderedInvoiceItems,
  voidInvoice,
  withOrderedInvoiceCharges,
  withOrderedInvoiceItemRows,
  type CustomerSnapshot,
  type OrderForInvoice
} from '~/lib/invoices'
import { money, moneyString } from '~/lib/money'
import {
  orderedOrderItems,
  withOrderedOrderCharges,
  withOrderedOrderItemRows
} from '~/lib/orders'
import { recordPayment, refundPayment, voidPayment } from '~/lib/payments'
import {
  assertInvoicingEnabled,
  getRestaurantPlanCached
} from '~/lib/plan-limits'
import {
  assertCanManageRestaurant,
  assertCanOperateRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { likeContains } from '~/lib/search'
import { optionalStringValidation, stringValidation } from '~/lib/validations'
import {
  closeSessionWithInvoiceSchema,
  createInvoiceFromOrdersSchema,
  listInvoicesFiltersSchema,
  previewInvoiceFromOrdersSchema,
  recordPaymentSchema,
  refundPaymentSchema,
  voidInvoiceSchema,
  voidPaymentSchema
} from './invoices.validation'

/**
 * Predicate excluding sales orders that already sit on an unreleased invoice.
 *
 * Correlated on purpose. Materialising the active links into a `NOT IN` list
 * costs one bind parameter per link, and Postgres caps a statement at 65535
 * parameters, so a busy restaurant would eventually fail the query outright.
 * This form carries no parameters and probes
 * `invoice_orders_one_active_invoice_per_order_idx` once per candidate row.
 *
 * Pass the aliased table from a relational-query `where` callback. Drizzle
 * aliases the root table there, so the module-level column would correlate
 * against a name that is not in scope.
 */
function notActivelyInvoiced(salesOrderId: SQLWrapper) {
  // Built with `db`, never executed: `notExists` only compiles it into the
  // outer statement, so this is safe inside a transaction.
  return notExists(
    db
      .select({ one: sql`1` })
      .from(invoiceOrdersTable)
      .where(
        and(
          eq(invoiceOrdersTable.salesOrderId, salesOrderId),
          isNull(invoiceOrdersTable.releasedAt)
        )
      )
  )
}

// ─── Shared loaders ──────────────────────────────────────────────────────────

async function loadRestaurantSnapshot(restaurantId: string) {
  const restaurant = await db.query.restaurantsTable.findFirst({
    where: eq(restaurantsTable.id, restaurantId),
    columns: {
      id: true,
      name: true,
      phone: true,
      email: true,
      gstin: true,
      pan: true,
      taxNumber: true,
      addressLine1: true,
      addressLine2: true,
      city: true,
      state: true,
      postalCode: true,
      country: true,
      currencyCode: true,
      taxRounding: true,
      roundingMode: true
    }
  })
  if (!restaurant)
    throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
  return restaurant
}

async function loadOrdersForInvoice(
  restaurantId: string,
  salesOrderIds: string[],
  client: typeof db | DbTx = db
): Promise<OrderForInvoice[]> {
  const orders = await client.query.salesOrdersTable.findMany({
    where: and(
      eq(salesOrdersTable.restaurantId, restaurantId),
      inArray(salesOrdersTable.id, salesOrderIds)
    ),
    with: {
      items: {
        with: withOrderedOrderItemRows,
        orderBy: orderedOrderItems
      },
      charges: withOrderedOrderCharges,
      invoiceOrders: {
        where: isNull(invoiceOrdersTable.releasedAt),
        columns: { id: true, invoiceId: true }
      }
    }
  })

  if (orders.length !== salesOrderIds.length) {
    throw new AppError(
      AppErrorCode.NOT_FOUND,
      'One or more orders were not found in this restaurant.'
    )
  }

  for (const order of orders) {
    if (order.status !== 'completed') {
      throw new AppError(
        AppErrorCode.BAD_REQUEST,
        `Order #${order.orderNumber} is ${order.status} and cannot be invoiced. Only completed orders can be invoiced.`
      )
    }
    if (order.invoiceOrders.length > 0) {
      throw new AppError(
        AppErrorCode.BAD_REQUEST,
        `Order #${order.orderNumber} is already on an active invoice.`
      )
    }
  }

  return orders as OrderForInvoice[]
}

function defaultCustomerFromOrders(
  orders: OrderForInvoice[]
): CustomerSnapshot {
  const first = orders[0]!
  return {
    customerName: first.customerName,
    customerEmail: first.customerEmail,
    customerPhone: first.customerPhone,
    customerTaxNumber: first.customerTaxNumber,
    customerNotes: first.customerNotes
  }
}

// ─── Queries ─────────────────────────────────────────────────────────────────

export const getInvoicesAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['invoiceNumber', 'issuedAt', 'total', 'amountPaid']),
      search: optionalStringValidation,
      filters: listInvoicesFiltersSchema
    })
  )
  .action(
    withWideEvent(
      'getInvoicesAction',
      async ({ parsedInput, ctx: { user } }) => {
        const {
          restaurantId,
          page,
          limit,
          sortBy,
          sortOrder,
          search,
          filters
        } = parsedInput

        await assertMember(restaurantId, user.id)

        const where = and(
          eq(invoicesTable.restaurantId, restaurantId),
          search
            ? or(
                ilike(invoicesTable.invoiceNumber, likeContains(search)),
                ilike(invoicesTable.customerName, likeContains(search)),
                ilike(invoicesTable.customerPhone, likeContains(search))
              )
            : undefined,
          filters?.status && filters.status.length > 0
            ? inArray(invoicesTable.status, filters.status)
            : undefined,
          filters?.settlementStatus && filters.settlementStatus.length > 0
            ? inArray(invoicesTable.settlementStatus, filters.settlementStatus)
            : undefined,
          filters?.refundStatus && filters.refundStatus.length > 0
            ? inArray(invoicesTable.refundStatus, filters.refundStatus)
            : undefined
        )

        const sortColumn = invoicesTable[sortBy || 'issuedAt']

        const [invoices, total] = await Promise.all([
          db.query.invoicesTable.findMany({
            where,
            columns: {
              id: true,
              invoiceNumber: true,
              status: true,
              settlementStatus: true,
              refundStatus: true,
              customerName: true,
              customerPhone: true,
              tableName: true,
              currencyCode: true,
              total: true,
              amountPaid: true,
              amountRefunded: true,
              issuedAt: true,
              voidedAt: true
            },
            limit,
            offset: (page - 1) * limit,
            orderBy: [
              sortOrder === SortOrderEnum.ASC
                ? asc(sortColumn)
                : desc(sortColumn),
              desc(invoicesTable.issuedAt)
            ]
          }),
          db.select({ count: count() }).from(invoicesTable).where(where)
        ])

        return [invoices, total[0]?.count || 0] as const
      }
    )
  )

export const getInvoiceByIdAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      invoiceId: stringValidation
    })
  )
  .action(
    withWideEvent(
      'getInvoiceByIdAction',
      async ({ parsedInput: { restaurantId, invoiceId }, ctx: { user } }) => {
        await assertMember(restaurantId, user.id)

        const invoice = await db.query.invoicesTable.findFirst({
          where: and(
            eq(invoicesTable.id, invoiceId),
            eq(invoicesTable.restaurantId, restaurantId)
          ),
          with: {
            items: {
              with: withOrderedInvoiceItemRows,
              orderBy: orderedInvoiceItems
            },
            charges: withOrderedInvoiceCharges,
            taxSummary: {
              orderBy: asc(invoiceTaxSummaryTable.sortOrder)
            },
            orders: {
              with: {
                salesOrder: {
                  columns: {
                    id: true,
                    orderNumber: true,
                    source: true,
                    status: true,
                    total: true,
                    currencyCode: true
                  }
                }
              }
            },
            payments: {
              with: {
                refunds: true,
                recordedBy: {
                  columns: { id: true, name: true }
                },
                voidedBy: {
                  columns: { id: true, name: true }
                }
              },
              orderBy: desc(paymentsTable.receivedAt)
            },
            issuedBy: {
              columns: { id: true, name: true }
            },
            voidedBy: {
              columns: { id: true, name: true }
            }
          }
        })

        if (!invoice)
          throw new AppError(AppErrorCode.NOT_FOUND, 'Invoice not found.')

        const digits = currencyDigits(invoice.currencyCode)
        const balanceDue = moneyString(
          deriveBalanceDue(
            invoice.total,
            invoice.amountPaid,
            invoice.amountRefunded
          ),
          digits
        )

        // Refundable amounts are computed here, at scale, so the client never
        // subtracts money in floating point.
        const payments = invoice.payments.map(payment => ({
          ...payment,
          refundableAmount: moneyString(
            money(payment.amount).sub(payment.refundedAmount),
            digits
          )
        }))

        return { ...invoice, payments, balanceDue }
      }
    )
  )

export const getUninvoicedOrdersAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      sessionId: optionalStringValidation,
      search: optionalStringValidation,
      limit: z.coerce.number().int().positive().max(100).optional().default(50)
    })
  )
  .action(
    withWideEvent(
      'getUninvoicedOrdersAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { restaurantId, sessionId, search, limit } = parsedInput

        await assertMember(restaurantId, user.id)

        const orders = await db.query.salesOrdersTable.findMany({
          where: table =>
            and(
              eq(table.restaurantId, restaurantId),
              eq(table.status, 'completed'),
              sessionId ? eq(table.sessionId, sessionId) : undefined,
              notActivelyInvoiced(table.id),
              search
                ? or(
                    ilike(table.orderNumber, likeContains(search)),
                    ilike(table.customerName, likeContains(search)),
                    ilike(table.customerPhone, likeContains(search))
                  )
                : undefined
            ),
          columns: {
            id: true,
            orderNumber: true,
            source: true,
            customerName: true,
            customerPhone: true,
            customerEmail: true,
            customerTaxNumber: true,
            customerNotes: true,
            currencyCode: true,
            total: true,
            createdAt: true,
            sessionId: true,
            tableId: true
          },
          with: {
            table: { columns: { name: true } }
          },
          orderBy: desc(salesOrdersTable.createdAt),
          limit
        })

        return orders
      }
    )
  )

/**
 * Preview session close: billable orders, whether customer details differ,
 * and whether an invoice would be created.
 */
export const previewSessionCloseAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      sessionId: stringValidation
    })
  )
  .action(
    withWideEvent(
      'previewSessionCloseAction',
      async ({ parsedInput: { restaurantId, sessionId }, ctx: { user } }) => {
        await assertCanOperateRestaurant(restaurantId, user.id)

        const session = await db.query.restaurantTableSessionsTable.findFirst({
          where: and(
            eq(restaurantTableSessionsTable.id, sessionId),
            eq(restaurantTableSessionsTable.restaurantId, restaurantId),
            isNull(restaurantTableSessionsTable.endedAt)
          ),
          with: {
            table: { columns: { id: true, name: true } }
          }
        })

        if (!session)
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'Active session not found.'
          )

        const [activeOrders] = await db
          .select({ count: count() })
          .from(salesOrdersTable)
          .where(
            and(
              eq(salesOrdersTable.sessionId, sessionId),
              inArray(salesOrdersTable.status, [
                'pending',
                'preparing',
                'ready'
              ])
            )
          )

        const billableOrders = (await db.query.salesOrdersTable.findMany({
          where: table =>
            and(
              eq(table.sessionId, sessionId),
              eq(table.restaurantId, restaurantId),
              eq(table.status, 'completed'),
              notActivelyInvoiced(table.id)
            ),
          with: {
            items: {
              with: withOrderedOrderItemRows,
              orderBy: orderedOrderItems
            },
            charges: withOrderedOrderCharges
          },
          orderBy: asc(salesOrdersTable.createdAt)
        })) as OrderForInvoice[]

        const customerKeys = new Set(billableOrders.map(o => customerKey(o)))

        // The estimate is the invoice computation itself, so what the staff
        // member sees before closing is what the invoice will say.
        const restaurant = await loadRestaurantSnapshot(restaurantId)
        const zero = moneyString(0, currencyDigits(restaurant.currencyCode))
        const estimate =
          billableOrders.length > 0
            ? computeInvoiceTotals(billableOrders, restaurant).overall
            : null

        return {
          sessionId: session.id,
          tableName: session.table?.name ?? null,
          activeOrderCount: activeOrders?.count ?? 0,
          billableOrders: billableOrders.map(order => ({
            id: order.id,
            orderNumber: order.orderNumber,
            customerName: order.customerName,
            customerEmail: order.customerEmail,
            customerPhone: order.customerPhone,
            customerTaxNumber: order.customerTaxNumber,
            customerNotes: order.customerNotes,
            currencyCode: order.currencyCode,
            total: order.total
          })),
          customerDetailsDiffer: customerKeys.size > 1,
          suggestedCustomer:
            billableOrders.length > 0
              ? defaultCustomerFromOrders(billableOrders)
              : null,
          estimatedTotal: estimate?.total ?? zero,
          estimatedChargeSubtotal: estimate?.charge.subtotal ?? zero,
          currencyCode: restaurant.currencyCode
        }
      }
    )
  )

// ─── Mutations ───────────────────────────────────────────────────────────────

/**
 * Totals the invoice would carry for these orders, computed the way
 * `createInvoiceFromOrdersAction` computes them. The dialog shows this figure
 * rather than a sum of order totals, which differs under the `invoice` policy.
 */
export const previewInvoiceFromOrdersAction = authActionClient
  .inputSchema(previewInvoiceFromOrdersSchema)
  .action(
    withWideEvent(
      'previewInvoiceFromOrdersAction',
      async ({
        parsedInput: { restaurantId, salesOrderIds },
        ctx: { user }
      }) => {
        await assertMember(restaurantId, user.id)

        const uniqueIds = Array.from(new Set(salesOrderIds))
        const [restaurant, orders] = await Promise.all([
          loadRestaurantSnapshot(restaurantId),
          loadOrdersForInvoice(restaurantId, uniqueIds)
        ])
        const { overall } = computeInvoiceTotals(orders, restaurant)

        return {
          currencyCode: restaurant.currencyCode,
          subTotal: overall.subtotal,
          chargeSubtotal: overall.charge.subtotal,
          totalTax: overall.totalTax,
          total: overall.total
        }
      }
    )
  )

export const createInvoiceFromOrdersAction = authActionClient
  .inputSchema(createInvoiceFromOrdersSchema)
  .action(
    withWideEvent(
      'createInvoiceFromOrdersAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { restaurantId, salesOrderIds, customer } = parsedInput

        await assertCanOperateRestaurant(restaurantId, user.id)
        await assertInvoicingEnabled(restaurantId)

        const restaurant = await loadRestaurantSnapshot(restaurantId)
        const uniqueIds = Array.from(new Set(salesOrderIds))

        return db.transaction(async tx => {
          // Lock completed order rows
          const lockedOrders = await tx
            .select({ id: salesOrdersTable.id })
            .from(salesOrdersTable)
            .where(
              and(
                eq(salesOrdersTable.restaurantId, restaurantId),
                inArray(salesOrdersTable.id, uniqueIds)
              )
            )
            .for('update')

          if (lockedOrders.length !== uniqueIds.length) {
            throw new AppError(
              AppErrorCode.NOT_FOUND,
              'One or more orders were not found in this restaurant.'
            )
          }

          const orders = await loadOrdersForInvoice(restaurantId, uniqueIds, tx)

          // Re-check active invoice links inside the transaction
          const activeLinks = await tx
            .select({
              salesOrderId: invoiceOrdersTable.salesOrderId
            })
            .from(invoiceOrdersTable)
            .where(
              and(
                inArray(invoiceOrdersTable.salesOrderId, uniqueIds),
                isNull(invoiceOrdersTable.releasedAt)
              )
            )
            .for('update')

          if (activeLinks.length > 0) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              'One or more selected orders are already on an active invoice.'
            )
          }

          // Snapshot table only when all selected orders share the same table.
          const ordersWithTable = await tx.query.salesOrdersTable.findMany({
            where: inArray(salesOrdersTable.id, uniqueIds),
            columns: { tableId: true },
            with: { table: { columns: { id: true, name: true } } }
          })
          const distinctTableIds = new Set(
            ordersWithTable.map(o => o.tableId).filter(Boolean)
          )
          let tableId: string | null = null
          let tableName: string | null = null
          if (distinctTableIds.size === 1) {
            const withTable = ordersWithTable.find(o => o.table)
            tableId = withTable?.table?.id ?? null
            tableName = withTable?.table?.name ?? null
          }

          const invoice = await createInvoiceFromOrders(tx, {
            restaurantId,
            restaurant,
            orders,
            customer: {
              customerName: customer.customerName,
              customerEmail: customer.customerEmail || null,
              customerPhone: customer.customerPhone || null,
              customerTaxNumber: customer.customerTaxNumber || null,
              customerNotes: customer.customerNotes || null
            },
            sessionId: null,
            tableId,
            tableName,
            issuedByUserId: user.id
          })

          return {
            id: invoice.id,
            invoiceNumber: invoice.invoiceNumber,
            total: invoice.total,
            currencyCode: invoice.currencyCode
          }
        })
      }
    )
  )

/**
 * Close a table session. When plan invoicing is enabled and billable orders
 * remain, creates a session-close invoice (requires customer when details differ).
 */
export const closeTableSessionWithInvoiceAction = authActionClient
  .inputSchema(closeSessionWithInvoiceSchema)
  .action(
    withWideEvent(
      'closeTableSessionWithInvoiceAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { restaurantId, sessionId, customer } = parsedInput

        await assertCanOperateRestaurant(restaurantId, user.id)

        const restaurant = await loadRestaurantSnapshot(restaurantId)

        // Closing a table is not an invoicing action, so a plan without
        // invoicing closes the session and skips the bill. Read the flag
        // rather than catching the assertion: a failure to load the plan must
        // surface, not be read as "this plan has no invoicing" and leave the
        // orders silently unbilled.
        const plan = await getRestaurantPlanCached(restaurantId)
        const planAllowsInvoicing = plan?.enableInvoicing ?? false

        return db.transaction(async tx => {
          const [session] = await tx
            .select()
            .from(restaurantTableSessionsTable)
            .where(
              and(
                eq(restaurantTableSessionsTable.id, sessionId),
                eq(restaurantTableSessionsTable.restaurantId, restaurantId),
                isNull(restaurantTableSessionsTable.endedAt)
              )
            )
            .for('update')
            .limit(1)

          if (!session)
            throw new AppError(
              AppErrorCode.NOT_FOUND,
              'Active session not found.'
            )

          const [activeOrders] = await tx
            .select({ count: count() })
            .from(salesOrdersTable)
            .where(
              and(
                eq(salesOrdersTable.sessionId, sessionId),
                inArray(salesOrdersTable.status, [
                  'pending',
                  'preparing',
                  'ready'
                ])
              )
            )

          if ((activeOrders?.count ?? 0) > 0) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              'Complete or cancel all active orders before closing this session.'
            )
          }

          // Prevent new orders from racing: session is locked; close after invoice work.

          let invoiceResult: {
            id: string
            invoiceNumber: string
            total: string
            currencyCode: string
          } | null = null

          if (planAllowsInvoicing) {
            const billableOrderRows = await tx
              .select({ id: salesOrdersTable.id })
              .from(salesOrdersTable)
              .where(
                and(
                  eq(salesOrdersTable.sessionId, sessionId),
                  eq(salesOrdersTable.restaurantId, restaurantId),
                  eq(salesOrdersTable.status, 'completed'),
                  notActivelyInvoiced(salesOrdersTable.id)
                )
              )
              .for('update')

            const billableIds = billableOrderRows.map(r => r.id)

            if (billableIds.length > 0) {
              // Load full order graphs for snapshotting
              const orders = (await tx.query.salesOrdersTable.findMany({
                where: inArray(salesOrdersTable.id, billableIds),
                with: {
                  items: {
                    with: withOrderedOrderItemRows,
                    orderBy: orderedOrderItems
                  },
                  charges: withOrderedOrderCharges,
                  invoiceOrders: {
                    where: isNull(invoiceOrdersTable.releasedAt),
                    columns: { id: true }
                  },
                  table: { columns: { id: true, name: true } }
                }
              })) as OrderForInvoice[] &
                Array<{ table?: { id: string; name: string } | null }>

              // Race: another invoice may have claimed them
              for (const order of orders) {
                if (
                  (
                    order as OrderForInvoice & {
                      invoiceOrders: Array<{ id: string }>
                    }
                  ).invoiceOrders?.length
                ) {
                  throw new AppError(
                    AppErrorCode.BAD_REQUEST,
                    `Order #${order.orderNumber} was invoiced by another process. Retry closing the session.`
                  )
                }
              }

              const keys = new Set(orders.map(o => customerKey(o)))
              if (keys.size > 1 && !customer?.customerName) {
                throw new AppError(
                  AppErrorCode.BAD_REQUEST,
                  'Customer details differ across orders. Confirm the invoice customer before closing.'
                )
              }

              const customerSnapshot: CustomerSnapshot = customer?.customerName
                ? {
                    customerName: customer.customerName,
                    customerEmail: customer.customerEmail || null,
                    customerPhone: customer.customerPhone || null,
                    customerTaxNumber: customer.customerTaxNumber || null,
                    customerNotes: customer.customerNotes || null
                  }
                : defaultCustomerFromOrders(orders)

              const table = (
                orders[0] as OrderForInvoice & {
                  table?: { id: string; name: string } | null
                }
              )?.table

              const invoice = await createInvoiceFromOrders(tx, {
                restaurantId,
                restaurant,
                orders,
                customer: customerSnapshot,
                sessionId,
                tableId: table?.id ?? session.tableId,
                tableName: table?.name ?? null,
                issuedByUserId: user.id
              })

              invoiceResult = {
                id: invoice.id,
                invoiceNumber: invoice.invoiceNumber,
                total: invoice.total,
                currencyCode: invoice.currencyCode
              }
            }
          }

          const [closed] = await tx
            .update(restaurantTableSessionsTable)
            .set({ endedAt: new Date() })
            .where(
              and(
                eq(restaurantTableSessionsTable.id, sessionId),
                eq(restaurantTableSessionsTable.restaurantId, restaurantId),
                isNull(restaurantTableSessionsTable.endedAt)
              )
            )
            .returning({
              id: restaurantTableSessionsTable.id,
              endedAt: restaurantTableSessionsTable.endedAt
            })

          if (!closed)
            throw new AppError(
              AppErrorCode.INTERNAL,
              'Failed to close session.'
            )

          return { session: closed, invoice: invoiceResult }
        })
      }
    )
  )

export const recordPaymentAction = authActionClient
  .inputSchema(recordPaymentSchema)
  .action(
    withWideEvent(
      'recordPaymentAction',
      async ({ parsedInput, ctx: { user } }) => {
        const {
          restaurantId,
          invoiceId,
          method,
          amount,
          paymentReference,
          notes,
          receivedAt
        } = parsedInput

        await assertCanOperateRestaurant(restaurantId, user.id)
        await assertInvoicingEnabled(restaurantId)

        return db.transaction(async tx => {
          const invoice = await lockInvoice(tx, invoiceId, restaurantId)
          if (!invoice)
            throw new AppError(AppErrorCode.NOT_FOUND, 'Invoice not found.')

          const { payment, caches, balanceDue } = await recordPayment(tx, {
            restaurantId,
            invoice,
            method,
            amount,
            paymentReference,
            notes,
            receivedAt,
            recordedByUserId: user.id
          })

          return {
            payment,
            settlementStatus: caches.settlementStatus,
            amountPaid: caches.amountPaid,
            balanceDue
          }
        })
      }
    )
  )

/**
 * Reversals: void payment, refund, void invoice.
 *
 * These move money back out, so they are restricted to owner and admin.
 * Staff keep `recordPaymentAction` so the floor can take payments.
 *
 * The rows they write are the audit trail. A voided payment and a voided
 * invoice are terminal: `voidedByUserId`, `voidedAt`, and `voidReason` are
 * written once and never edited, and refunds are only inserted, never updated.
 * That is why there is no separate audit log. Keep it that way: a code path
 * that edits a voided payment, a voided invoice, or an existing refund breaks
 * the trail. Correct a bad invoice by voiding it and issuing a new one, which
 * is what `voidInvoiceAction` releases the orders for.
 */

export const voidPaymentAction = authActionClient
  .inputSchema(voidPaymentSchema)
  .action(
    withWideEvent(
      'voidPaymentAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { restaurantId, paymentId, voidReason } = parsedInput

        await assertCanManageRestaurant(restaurantId, user.id)
        await assertInvoicingEnabled(restaurantId)

        return db.transaction(async tx => {
          // invoice → payment (same order as voidInvoiceAction)
          const locked = await lockInvoiceThenPayment(
            tx,
            paymentId,
            restaurantId
          )
          if (!locked)
            throw new AppError(AppErrorCode.NOT_FOUND, 'Payment not found.')

          await voidPayment(tx, {
            invoice: locked.invoice,
            payment: locked.payment,
            voidReason,
            voidedByUserId: user.id
          })

          return { success: true as const }
        })
      }
    )
  )

export const refundPaymentAction = authActionClient
  .inputSchema(refundPaymentSchema)
  .action(
    withWideEvent(
      'refundPaymentAction',
      async ({ parsedInput, ctx: { user } }) => {
        const {
          restaurantId,
          paymentId,
          method,
          amount,
          reason,
          paymentReference
        } = parsedInput

        await assertCanManageRestaurant(restaurantId, user.id)
        await assertInvoicingEnabled(restaurantId)

        return db.transaction(async tx => {
          // invoice → payment (same order as voidInvoiceAction)
          const locked = await lockInvoiceThenPayment(
            tx,
            paymentId,
            restaurantId
          )
          if (!locked)
            throw new AppError(AppErrorCode.NOT_FOUND, 'Payment not found.')

          const { paymentStatus, refundedAmount } = await refundPayment(tx, {
            invoice: locked.invoice,
            payment: locked.payment,
            method,
            amount,
            reason,
            paymentReference,
            recordedByUserId: user.id
          })

          return { success: true as const, paymentStatus, refundedAmount }
        })
      }
    )
  )

export const voidInvoiceAction = authActionClient
  .inputSchema(voidInvoiceSchema)
  .action(
    withWideEvent(
      'voidInvoiceAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { restaurantId, invoiceId, voidReason } = parsedInput

        await assertCanManageRestaurant(restaurantId, user.id)
        await assertInvoicingEnabled(restaurantId)

        return db.transaction(async tx => {
          // invoice → payments. Payment refund/void use the same parent-first order.
          const invoice = await lockInvoice(tx, invoiceId, restaurantId)
          if (!invoice)
            throw new AppError(AppErrorCode.NOT_FOUND, 'Invoice not found.')

          const payments = await tx
            .select()
            .from(paymentsTable)
            .where(eq(paymentsTable.invoiceId, invoiceId))
            .for('update')

          await voidInvoice(tx, {
            invoice,
            payments,
            voidReason,
            voidedByUserId: user.id
          })

          return { success: true as const }
        })
      }
    )
  )
