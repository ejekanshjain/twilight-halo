'use server'

import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~/db'
import {
  menuItemAddOnGroupsTable,
  menuItemAddOnsTable,
  menuItemsTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  salesOrderItemAddOnsTable,
  salesOrderItemsTable,
  salesOrderItemTaxRatesTable,
  salesOrdersTable,
  taxRatesTable
} from '~/db/schema'
import { resolveAddOnSelection } from '~/lib/add-ons'
import { calculate, type CalcItem } from '~/lib/calculation'
import {
  MAX_LINE_ITEM_ADD_ONS,
  MAX_ORDER_ITEM_QUANTITY,
  MAX_ORDER_ITEMS
} from '~/lib/constants'
import { currencyDigits } from '~/lib/currency'
import { AppError, AppErrorCode } from '~/lib/errors'
import { money } from '~/lib/money'
import { assertOrderQuota } from '~/lib/plan-limits'
import {
  assertCanOperateRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import {
  optionalNotesValidation,
  optionalPhoneFieldValidation,
  optionalStringValidation,
  stringValidation
} from '~/lib/validations'

const activeOrderStatuses = ['pending', 'preparing', 'ready'] as const

export const getLiveSessionsOverviewAction = authActionClient
  .inputSchema(z.object({ restaurantId: stringValidation }))
  .action(
    withWideEvent(
      'getLiveSessionsOverviewAction',
      async ({ parsedInput: { restaurantId }, ctx: { user } }) => {
        await assertCanOperateRestaurant(restaurantId, user.id)

        const [tables, sessions] = await Promise.all([
          db.query.restaurantTablesTable.findMany({
            where: eq(restaurantTablesTable.restaurantId, restaurantId),
            orderBy: asc(restaurantTablesTable.name)
          }),
          db.query.restaurantTableSessionsTable.findMany({
            where: and(
              eq(restaurantTableSessionsTable.restaurantId, restaurantId),
              isNull(restaurantTableSessionsTable.endedAt)
            )
          })
        ])

        const activeSessionIds = sessions.map(session => session.id)
        const orderCounts = activeSessionIds.length
          ? await db
              .select({
                sessionId: salesOrdersTable.sessionId,
                count: sql<number>`count(*)::int`
              })
              .from(salesOrdersTable)
              .where(
                and(
                  inArray(salesOrdersTable.sessionId, activeSessionIds),
                  inArray(salesOrdersTable.status, [...activeOrderStatuses])
                )
              )
              .groupBy(salesOrdersTable.sessionId)
          : []

        const sessionByTableId = new Map(
          sessions.map(session => [session.tableId, session])
        )
        const orderCountBySessionId = new Map(
          orderCounts.map(row => [row.sessionId, row.count])
        )

        return tables.map(table => {
          const session = sessionByTableId.get(table.id)
          return {
            ...table,
            activeSession: session
              ? {
                  id: session.id,
                  startedAt: session.startedAt,
                  activeOrderCount: orderCountBySessionId.get(session.id) ?? 0
                }
              : null
          }
        })
      }
    )
  )

export const startTableSessionAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      tableId: stringValidation
    })
  )
  .action(
    withWideEvent(
      'startTableSessionAction',
      async ({ parsedInput: { restaurantId, tableId }, ctx: { user } }) => {
        await assertCanOperateRestaurant(restaurantId, user.id)

        const table = await db.query.restaurantTablesTable.findFirst({
          where: and(
            eq(restaurantTablesTable.id, tableId),
            eq(restaurantTablesTable.restaurantId, restaurantId),
            eq(restaurantTablesTable.isActive, true)
          ),
          columns: { id: true }
        })

        if (!table) {
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'Table not found or inactive.'
          )
        }

        const existing = await db.query.restaurantTableSessionsTable.findFirst({
          where: and(
            eq(restaurantTableSessionsTable.restaurantId, restaurantId),
            eq(restaurantTableSessionsTable.tableId, tableId),
            isNull(restaurantTableSessionsTable.endedAt)
          ),
          columns: { id: true }
        })

        if (existing) return existing

        const [created] = await db
          .insert(restaurantTableSessionsTable)
          .values({ restaurantId, tableId, customerName: '' })
          .onConflictDoNothing()
          .returning({ id: restaurantTableSessionsTable.id })

        if (!created)
          throw new AppError(AppErrorCode.INTERNAL, 'Failed to start session.')

        return created
      }
    )
  )

export const getLiveSessionAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      sessionId: stringValidation
    })
  )
  .action(
    withWideEvent(
      'getLiveSessionAction',
      async ({ parsedInput: { restaurantId, sessionId }, ctx: { user } }) => {
        await assertMember(restaurantId, user.id)

        const session = await db.query.restaurantTableSessionsTable.findFirst({
          where: and(
            eq(restaurantTableSessionsTable.id, sessionId),
            eq(restaurantTableSessionsTable.restaurantId, restaurantId)
          ),
          with: {
            table: true
          }
        })

        if (!session)
          throw new AppError(AppErrorCode.NOT_FOUND, 'Session not found.')
        return session
      }
    )
  )

export const getOrderableMenuItemsAction = authActionClient
  .inputSchema(z.object({ restaurantId: stringValidation }))
  .action(
    withWideEvent(
      'getOrderableMenuItemsAction',
      async ({ parsedInput: { restaurantId }, ctx: { user } }) => {
        await assertCanOperateRestaurant(restaurantId, user.id)

        const items = await db.query.menuItemsTable.findMany({
          where: and(
            eq(menuItemsTable.restaurantId, restaurantId),
            eq(menuItemsTable.status, 'active'),
            eq(menuItemsTable.isAvailable, true)
          ),
          columns: {
            id: true,
            name: true,
            price: true,
            type: true
          },
          with: {
            category: {
              columns: {
                name: true,
                sortOrder: true
              }
            },
            addOnGroups: {
              columns: {
                id: true,
                name: true,
                isRequired: true,
                minSelections: true,
                maxSelections: true
              },
              orderBy: asc(menuItemAddOnGroupsTable.sortOrder),
              with: {
                addOns: {
                  columns: {
                    id: true,
                    name: true,
                    price: true,
                    isAvailable: true
                  },
                  orderBy: asc(menuItemAddOnsTable.sortOrder)
                }
              }
            }
          },
          orderBy: asc(menuItemsTable.name)
        })

        return items
          .map(({ category, ...item }) => ({
            ...item,
            categoryName: category?.name ?? null,
            categorySortOrder: category?.sortOrder ?? Number.MAX_SAFE_INTEGER
          }))
          .sort(
            (a, b) =>
              a.categorySortOrder - b.categorySortOrder ||
              a.name.localeCompare(b.name)
          )
      }
    )
  )

export const createSessionOrderAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      sessionId: stringValidation,
      customerName: optionalStringValidation,
      customerPhone: optionalPhoneFieldValidation,
      customerNotes: optionalNotesValidation,
      items: z
        .array(
          z.object({
            menuItemId: stringValidation,
            quantity: z.number().int().min(1).max(MAX_ORDER_ITEM_QUANTITY),
            addOnIds: z
              .array(stringValidation)
              .max(MAX_LINE_ITEM_ADD_ONS)
              .nullish()
          })
        )
        .min(1)
        .max(MAX_ORDER_ITEMS)
    })
  )
  .action(
    withWideEvent(
      'createSessionOrderAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { restaurantId, sessionId, items } = parsedInput

        await assertCanOperateRestaurant(restaurantId, user.id)

        const session = await db.query.restaurantTableSessionsTable.findFirst({
          where: and(
            eq(restaurantTableSessionsTable.id, sessionId),
            eq(restaurantTableSessionsTable.restaurantId, restaurantId),
            isNull(restaurantTableSessionsTable.endedAt)
          ),
          with: {
            table: {
              columns: {
                id: true,
                name: true
              }
            },
            restaurant: {
              columns: {
                currencyCode: true,
                taxRounding: true,
                roundingMode: true
              }
            }
          }
        })

        if (!session)
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'Active session not found.'
          )

        await assertOrderQuota(restaurantId)

        const menuItemIds = Array.from(
          new Set(items.map(item => item.menuItemId))
        )
        const menuItems = await db.query.menuItemsTable.findMany({
          where: and(
            eq(menuItemsTable.restaurantId, restaurantId),
            eq(menuItemsTable.status, 'active'),
            eq(menuItemsTable.isAvailable, true),
            inArray(menuItemsTable.id, menuItemIds)
          ),
          columns: {
            id: true,
            name: true,
            price: true,
            isTaxable: true,
            taxClassId: true
          },
          with: {
            category: {
              columns: {
                name: true
              }
            },
            addOnGroups: {
              columns: {
                id: true,
                name: true,
                isRequired: true,
                minSelections: true,
                maxSelections: true
              },
              with: {
                addOns: {
                  columns: {
                    id: true,
                    name: true,
                    price: true,
                    isAvailable: true
                  }
                }
              }
            }
          }
        })

        if (menuItems.length !== menuItemIds.length) {
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'One or more menu items are no longer available.'
          )
        }

        const menuItemById = new Map(menuItems.map(item => [item.id, item]))

        const taxClassIds = Array.from(
          new Set(
            menuItems
              .filter(item => item.isTaxable && item.taxClassId)
              .map(item => item.taxClassId as string)
          )
        )

        const allTaxRates = taxClassIds.length
          ? await db.query.taxRatesTable.findMany({
              where: inArray(taxRatesTable.taxClassId, taxClassIds),
              with: { taxClass: true }
            })
          : []

        const taxRatesByClassId = allTaxRates.reduce(
          (acc, rate) => {
            if (!acc[rate.taxClassId]) acc[rate.taxClassId] = []
            acc[rate.taxClassId]!.push(rate)
            return acc
          },
          {} as Record<string, typeof allTaxRates>
        )

        // Each input entry is its own order line: the same menu item with a
        // different add-on selection is stored separately. The combined item +
        // add-on price is what gets persisted as the line's unit price.
        const orderLines = items.map((line, index) => {
          const menuItem = menuItemById.get(line.menuItemId)
          if (!menuItem) {
            throw new AppError(
              AppErrorCode.NOT_FOUND,
              'One or more menu items are no longer available.'
            )
          }

          const resolution = resolveAddOnSelection(
            menuItem.addOnGroups,
            line.addOnIds ?? [],
            currencyDigits(session.restaurant.currencyCode)
          )
          if (!resolution.valid) {
            throw new AppError(AppErrorCode.BAD_REQUEST, resolution.reason)
          }

          const unitPrice = money(menuItem.price)
            .add(resolution.addOnPriceTotal)
            .toString()

          const rates =
            menuItem.isTaxable && menuItem.taxClassId
              ? taxRatesByClassId[menuItem.taxClassId] || []
              : []
          const isInclusive = rates[0]?.taxClass.includedInPrice ?? false

          const calcItem: CalcItem = {
            id: String(index),
            price: unitPrice,
            quantity: line.quantity,
            discounts: [],
            taxCalculationType: isInclusive ? 'inclusive' : 'exclusive',
            taxRates: rates.map(rate => ({
              sortOrder: rate.priority,
              name: rate.name,
              rate: rate.rate,
              exemptionType: 'none' as const,
              exemptionValue: '0'
            }))
          }

          return {
            menuItem,
            quantity: line.quantity,
            unitPrice,
            addOns: resolution.addOns,
            calcItem
          }
        })

        const { overall, itemsWithTotal } = calculate(
          orderLines.map(line => line.calcItem),
          {
            currencyCode: session.restaurant.currencyCode,
            taxRounding: session.restaurant.taxRounding,
            roundingMode: session.restaurant.roundingMode
          }
        )

        return db.transaction(async tx => {
          const [lockedSession] = await tx
            .select({ id: restaurantTableSessionsTable.id })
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

          if (!lockedSession) {
            throw new AppError(
              AppErrorCode.NOT_FOUND,
              'Active session not found.'
            )
          }

          const [order] = await tx
            .insert(salesOrdersTable)
            .values({
              restaurantId,
              tableId: session.tableId,
              sessionId,
              source: 'staff',
              customerName:
                parsedInput.customerName?.trim() ||
                `${session.table.name} guest`,
              customerPhone: parsedInput.customerPhone || null,
              customerNotes: parsedInput.customerNotes || null,
              currencyCode: session.restaurant.currencyCode,
              taxRounding: session.restaurant.taxRounding,
              roundingMode: session.restaurant.roundingMode,
              itemSubtotal: overall.item.subtotal,
              itemTotalDiscount: overall.item.totalDiscount,
              itemTotalTax: overall.item.totalTax,
              subTotal: overall.item.subtotal,
              totalDiscount: overall.item.totalDiscount,
              totalTax: overall.item.totalTax,
              total: overall.total
            })
            .returning({
              id: salesOrdersTable.id,
              orderNumber: salesOrdersTable.orderNumber
            })

          if (!order)
            throw new AppError(AppErrorCode.INTERNAL, 'Failed to create order.')

          for (let i = 0; i < orderLines.length; i++) {
            const line = orderLines[i]!
            const calcItem = itemsWithTotal[i]!

            const [orderItem] = await tx
              .insert(salesOrderItemsTable)
              .values({
                salesOrderId: order.id,
                menuItemId: line.menuItem.id,
                itemName: line.menuItem.name,
                categoryName: line.menuItem.category?.name ?? null,
                quantity: line.quantity,
                unitPrice: line.unitPrice,
                isTaxable: line.menuItem.isTaxable,
                taxClassId: line.menuItem.taxClassId,
                taxCalculationType: calcItem.taxCalculationType,
                subtotal: calcItem.subtotal,
                totalDiscount: calcItem.totalDiscount,
                totalTax: calcItem.totalTax,
                total: calcItem.total
              })
              .returning({ id: salesOrderItemsTable.id })

            if (!orderItem)
              throw new AppError(
                AppErrorCode.INTERNAL,
                'Failed to create order item.'
              )

            if (line.addOns.length) {
              await tx.insert(salesOrderItemAddOnsTable).values(
                line.addOns.map(addOn => ({
                  salesOrderItemId: orderItem.id,
                  addOnId: addOn.addOnId,
                  addOnName: addOn.name,
                  unitPrice: addOn.price
                }))
              )
            }

            if (calcItem.taxComponents.length) {
              await tx.insert(salesOrderItemTaxRatesTable).values(
                calcItem.taxComponents.map(component => ({
                  ...component,
                  salesOrderItemId: orderItem.id
                }))
              )
            }
          }

          return order
        })
      }
    )
  )
