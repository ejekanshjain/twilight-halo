'use server'

import { and, asc, count, eq, inArray, isNull, sql } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~/db'
import {
  menuCategoriesTable,
  menuItemsTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  salesOrderItemTaxRatesTable,
  salesOrderItemsTable,
  salesOrdersTable,
  taxRatesTable
} from '~/db/schema'
import {
  Calc_TaxCalculationType,
  Calc_TaxExemptionType,
  Calc_TransactionItem,
  calculate
} from '~/lib/calculation'
import { assertOrderQuota } from '~/lib/plan-limits'
import {
  assertCanOperateRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'

const activeOrderStatuses = ['pending', 'preparing', 'ready'] as const

export const getLiveSessionsOverviewAction = authActionClient
  .inputSchema(z.object({ restaurantId: stringValidation }))
  .action(async ({ parsedInput: { restaurantId }, ctx: { user } }) => {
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
  })

export const startTableSessionAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      tableId: stringValidation
    })
  )
  .action(async ({ parsedInput: { restaurantId, tableId }, ctx: { user } }) => {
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
      throw new Error('Table not found or inactive.')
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

    if (!created) throw new Error('Failed to start session.')

    return created
  })

export const closeTableSessionAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      sessionId: stringValidation
    })
  )
  .action(
    async ({ parsedInput: { restaurantId, sessionId }, ctx: { user } }) => {
      await assertCanOperateRestaurant(restaurantId, user.id)

      const session = await db.query.restaurantTableSessionsTable.findFirst({
        where: and(
          eq(restaurantTableSessionsTable.id, sessionId),
          eq(restaurantTableSessionsTable.restaurantId, restaurantId),
          isNull(restaurantTableSessionsTable.endedAt)
        ),
        columns: {
          id: true
        }
      })

      if (!session) {
        throw new Error('Active session not found.')
      }

      const [activeOrders] = await db
        .select({ count: count() })
        .from(salesOrdersTable)
        .where(
          and(
            eq(salesOrdersTable.sessionId, sessionId),
            inArray(salesOrdersTable.status, [...activeOrderStatuses])
          )
        )

      if ((activeOrders?.count ?? 0) > 0) {
        throw new Error(
          'Complete or cancel all active orders before closing this session.'
        )
      }

      const [closed] = await db
        .update(restaurantTableSessionsTable)
        .set({
          endedAt: new Date()
        })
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

      if (!closed) throw new Error('Failed to close session.')

      return closed
    }
  )

export const getLiveSessionAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      sessionId: stringValidation
    })
  )
  .action(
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

      if (!session) throw new Error('Session not found.')
      return session
    }
  )

export const getOrderableMenuItemsAction = authActionClient
  .inputSchema(z.object({ restaurantId: stringValidation }))
  .action(async ({ parsedInput: { restaurantId }, ctx: { user } }) => {
    await assertCanOperateRestaurant(restaurantId, user.id)

    return db
      .select({
        id: menuItemsTable.id,
        name: menuItemsTable.name,
        price: menuItemsTable.price,
        type: menuItemsTable.type,
        categoryName: menuCategoriesTable.name
      })
      .from(menuItemsTable)
      .leftJoin(
        menuCategoriesTable,
        eq(menuItemsTable.categoryId, menuCategoriesTable.id)
      )
      .where(
        and(
          eq(menuItemsTable.restaurantId, restaurantId),
          eq(menuItemsTable.status, 'active'),
          eq(menuItemsTable.isAvailable, true)
        )
      )
      .orderBy(asc(menuCategoriesTable.sortOrder), asc(menuItemsTable.name))
  })

export const createSessionOrderAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      sessionId: stringValidation,
      customerName: z.string().trim().max(255).optional(),
      customerPhone: z.string().trim().max(20).optional(),
      customerNotes: z.string().trim().max(1000).optional(),
      items: z
        .array(
          z.object({
            menuItemId: stringValidation,
            quantity: z.number().int().min(1).max(99)
          })
        )
        .min(1)
    })
  )
  .action(async ({ parsedInput, ctx: { user } }) => {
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
            enableOrdering: true
          }
        }
      }
    })

    if (!session) throw new Error('Active session not found.')
    if (!session.restaurant.enableOrdering) {
      throw new Error('Ordering is currently disabled for this restaurant.')
    }

    await assertOrderQuota(restaurantId)

    const quantityByItemId = new Map<string, number>()
    for (const item of items) {
      quantityByItemId.set(
        item.menuItemId,
        (quantityByItemId.get(item.menuItemId) ?? 0) + item.quantity
      )
    }

    const menuItemIds = Array.from(quantityByItemId.keys())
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
      }
    })

    if (menuItems.length !== menuItemIds.length) {
      throw new Error('One or more menu items are no longer available.')
    }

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

    const calcItems: Calc_TransactionItem[] = menuItems.map(item => {
      const rates =
        item.isTaxable && item.taxClassId
          ? taxRatesByClassId[item.taxClassId] || []
          : []
      const isInclusive = rates[0]?.taxClass.includedInPrice ?? false

      return {
        id: item.id,
        price: item.price.toString(),
        quantity: quantityByItemId.get(item.id) ?? 1,
        discounts: [],
        taxCalculationType: isInclusive
          ? Calc_TaxCalculationType.inclusive
          : Calc_TaxCalculationType.exclusive,
        taxRates: rates.map(rate => ({
          sortOrder: rate.priority,
          name: rate.name,
          rate: rate.rate,
          exemptionType: Calc_TaxExemptionType.none,
          exemptionValue: '0'
        }))
      }
    })

    const { overall, itemsWithTotal } = calculate(
      calcItems,
      session.restaurant.currencyCode
    )

    return db.transaction(async tx => {
      const [order] = await tx
        .insert(salesOrdersTable)
        .values({
          restaurantId,
          tableId: session.tableId,
          sessionId,
          customerName:
            parsedInput.customerName?.trim() || `${session.table.name} guest`,
          customerPhone: parsedInput.customerPhone || null,
          customerNotes: parsedInput.customerNotes || null,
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

      if (!order) throw new Error('Failed to create order.')

      for (let i = 0; i < menuItems.length; i++) {
        const menuItem = menuItems[i]!
        const calcItem = itemsWithTotal[i]!

        const [orderItem] = await tx
          .insert(salesOrderItemsTable)
          .values({
            salesOrderId: order.id,
            menuItemId: menuItem.id,
            itemName: menuItem.name,
            quantity: quantityByItemId.get(menuItem.id) ?? 1,
            unitPrice: menuItem.price.toString(),
            isTaxable: menuItem.isTaxable,
            taxClassId: menuItem.taxClassId,
            taxCalculationType: calcItem.taxCalculationType,
            subtotal: calcItem.subtotal,
            totalDiscount: calcItem.totalDiscount,
            totalTax: calcItem.totalTax,
            total: calcItem.total
          })
          .returning({ id: salesOrderItemsTable.id })

        if (calcItem.taxRates?.length && orderItem) {
          await tx.insert(salesOrderItemTaxRatesTable).values(
            calcItem.taxRates.map(rate => ({
              ...rate,
              salesOrderItemId: orderItem.id
            }))
          )
        }
      }

      return order
    })
  })
