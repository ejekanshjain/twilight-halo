'use server'

import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNull,
  lt,
  ne,
  sql
} from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~/db'
import {
  orderReviewsTable,
  paymentsTable,
  restaurantsTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  salesOrderItemsTable,
  salesOrdersTable
} from '~/db/schema'
import { currencyDigits } from '~/lib/currency'
import {
  assertDashboardDateRangeInput,
  bucketExpr,
  buildBucketKeys,
  getGranularity,
  getPreviousRange,
  hourExpr,
  pctDelta,
  toNumber,
  zeroFill
} from '~/lib/dashboard-metrics'
import { money, roundMoney } from '~/lib/money'
import { getPlanUsage } from '~/lib/plan-limits'
import { isManagerRole } from '~/lib/rbac'
import {
  assertCanManageRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { startOfDayInTimeZone } from '~/lib/timezone'
import { stringValidation, withDashboardDateRange } from '~/lib/validations'

const ACTIVE_ORDER_STATUSES = ['pending', 'preparing', 'ready'] as const

export const getRestaurantDashboard = authActionClient
  .inputSchema(
    withDashboardDateRange(
      z.object({
        restaurantId: stringValidation,
        from: z.coerce.date(),
        to: z.coerce.date()
      })
    )
  )
  .action(
    withWideEvent(
      'getRestaurantDashboard',
      async ({ parsedInput: { restaurantId, from, to }, ctx }) => {
        const membership = await assertMember(restaurantId, ctx.user.id)
        const canSeeFinancials = isManagerRole(membership.role)

        // Every date boundary below is the restaurant's local one, not the
        // server's: buckets, their generated keys, peak hours, and today's rollover
        // all have to agree or the chart series silently comes back empty.
        const restaurant = await db.query.restaurantsTable.findFirst({
          where: eq(restaurantsTable.id, restaurantId),
          columns: { timezone: true, currencyCode: true }
        })
        const timeZone = restaurant?.timezone ?? 'UTC'

        assertDashboardDateRangeInput(from, to, timeZone)
        const granularity = getGranularity(from, to, timeZone)
        const keys = buildBucketKeys(from, to, granularity, timeZone)
        const prev = getPreviousRange(from, to, timeZone)
        const todayStart = startOfDayInTimeZone(new Date(), timeZone)

        const inRestaurant = eq(salesOrdersTable.restaurantId, restaurantId)
        const inRange = and(
          inRestaurant,
          gte(salesOrdersTable.createdAt, from),
          lt(salesOrdersTable.createdAt, to)
        )
        const inPrevRange = and(
          inRestaurant,
          gte(salesOrdersTable.createdAt, prev.from),
          lt(salesOrdersTable.createdAt, prev.to)
        )

        /* ---------------- Operational (all roles) ---------------- */
        const [
          statusRows,
          activeStatusRows,
          sourceRows,
          todayRow,
          activeSessionsRow,
          activeTablesRow,
          ordersSeriesRows,
          peakRows,
          attentionRows,
          topItemsByQtyRows
        ] = await Promise.all([
          db
            .select({ status: salesOrdersTable.status, value: count() })
            .from(salesOrdersTable)
            .where(inRange)
            .groupBy(salesOrdersTable.status),
          // Live kitchen cards ignore the date filter so a stuck order still
          // counts after midnight when the range rolls to a new day.
          db
            .select({ status: salesOrdersTable.status, value: count() })
            .from(salesOrdersTable)
            .where(
              and(
                inRestaurant,
                inArray(salesOrdersTable.status, [...ACTIVE_ORDER_STATUSES])
              )
            )
            .groupBy(salesOrdersTable.status),
          db
            .select({ source: salesOrdersTable.source, value: count() })
            .from(salesOrdersTable)
            .where(inRange)
            .groupBy(salesOrdersTable.source),
          db
            .select({ value: count() })
            .from(salesOrdersTable)
            .where(
              and(inRestaurant, gte(salesOrdersTable.createdAt, todayStart))
            ),
          db
            .select({ value: count() })
            .from(restaurantTableSessionsTable)
            .where(
              and(
                eq(restaurantTableSessionsTable.restaurantId, restaurantId),
                isNull(restaurantTableSessionsTable.endedAt)
              )
            ),
          db
            .select({ value: count() })
            .from(restaurantTablesTable)
            .where(
              and(
                eq(restaurantTablesTable.restaurantId, restaurantId),
                eq(restaurantTablesTable.isActive, true)
              )
            ),
          db
            .select({
              bucket: bucketExpr(
                salesOrdersTable.createdAt,
                granularity,
                timeZone
              ),
              value: count()
            })
            .from(salesOrdersTable)
            .where(inRange)
            .groupBy(
              bucketExpr(salesOrdersTable.createdAt, granularity, timeZone)
            ),
          db
            .select({
              hour: hourExpr(salesOrdersTable.createdAt, timeZone),
              value: count()
            })
            .from(salesOrdersTable)
            .where(inRange)
            .groupBy(hourExpr(salesOrdersTable.createdAt, timeZone)),
          db
            .select({
              id: salesOrdersTable.id,
              orderNumber: salesOrdersTable.orderNumber,
              customerName: salesOrdersTable.customerName,
              status: salesOrdersTable.status,
              source: salesOrdersTable.source,
              total: salesOrdersTable.total,
              createdAt: salesOrdersTable.createdAt,
              tableName: restaurantTablesTable.name
            })
            .from(salesOrdersTable)
            .leftJoin(
              restaurantTablesTable,
              eq(salesOrdersTable.tableId, restaurantTablesTable.id)
            )
            .where(
              and(
                inRestaurant,
                inArray(salesOrdersTable.status, [...ACTIVE_ORDER_STATUSES])
              )
            )
            .orderBy(asc(salesOrdersTable.createdAt))
            .limit(8),
          db
            .select({
              name: salesOrderItemsTable.itemName,
              qty: sql<string>`coalesce(sum(${salesOrderItemsTable.quantity}), 0)`
            })
            .from(salesOrderItemsTable)
            .innerJoin(
              salesOrdersTable,
              eq(salesOrderItemsTable.salesOrderId, salesOrdersTable.id)
            )
            .where(inRange)
            .groupBy(salesOrderItemsTable.itemName)
            .orderBy(desc(sql`sum(${salesOrderItemsTable.quantity})`))
            .limit(8)
        ])

        const activeStatusMap = new Map(
          activeStatusRows.map(r => [r.status, r.value])
        )
        const peakMap = new Map(peakRows.map(r => [Number(r.hour), r.value]))

        const operational = {
          activeOrders: {
            pending: activeStatusMap.get('pending') ?? 0,
            preparing: activeStatusMap.get('preparing') ?? 0,
            ready: activeStatusMap.get('ready') ?? 0
          },
          todayOrders: todayRow[0]?.value ?? 0,
          activeSessions: activeSessionsRow[0]?.value ?? 0,
          activeTables: activeTablesRow[0]?.value ?? 0,
          ordersOverTime: zeroFill(keys, ordersSeriesRows),
          orderStatusBreakdown: statusRows.map(r => ({
            status: r.status,
            count: r.value
          })),
          orderSourceBreakdown: sourceRows.map(r => ({
            source: r.source,
            count: r.value
          })),
          peakHours: Array.from({ length: 24 }, (_, hour) => ({
            hour,
            orders: peakMap.get(hour) ?? 0
          })),
          topItemsByQuantity: topItemsByQtyRows.map(r => ({
            name: r.name,
            quantity: toNumber(r.qty)
          })),
          needsAttention: attentionRows.map(o => ({
            id: o.id,
            orderNumber: o.orderNumber,
            customerName: o.customerName,
            status: o.status,
            source: o.source,
            tableName: o.tableName,
            createdAt: o.createdAt,
            total: canSeeFinancials ? toNumber(o.total) : null
          }))
        }

        if (!canSeeFinancials) {
          return {
            role: membership.role,
            canSeeFinancials,
            operational,
            financial: null
          }
        }

        /* ---------------- Financial (owner/admin only) ---------------- */
        const completed = eq(salesOrdersTable.status, 'completed')
        const [
          revenueRow,
          revenuePrevRow,
          ordersRow,
          ordersPrevRow,
          paymentsRow,
          revenueSeriesRows,
          topItemsRevenueRows,
          revenueByCategoryRows,
          topTablesRows,
          ratingRow,
          ratingDistRows
        ] = await Promise.all([
          db
            .select({
              value: sql<string>`coalesce(sum(${salesOrdersTable.total}), 0)`,
              orders: count()
            })
            .from(salesOrdersTable)
            .where(and(inRange, completed)),
          db
            .select({
              value: sql<string>`coalesce(sum(${salesOrdersTable.total}), 0)`
            })
            .from(salesOrdersTable)
            .where(and(inPrevRange, completed)),
          db.select({ value: count() }).from(salesOrdersTable).where(inRange),
          db
            .select({ value: count() })
            .from(salesOrdersTable)
            .where(inPrevRange),
          db
            .select({
              value: sql<string>`coalesce(sum(${paymentsTable.amount} - ${paymentsTable.refundedAmount}), 0)`
            })
            .from(paymentsTable)
            .where(
              and(
                eq(paymentsTable.restaurantId, restaurantId),
                ne(paymentsTable.status, 'voided'),
                gte(paymentsTable.receivedAt, from),
                lt(paymentsTable.receivedAt, to)
              )
            ),
          db
            .select({
              bucket: bucketExpr(
                salesOrdersTable.createdAt,
                granularity,
                timeZone
              ),
              value: sql<string>`coalesce(sum(${salesOrdersTable.total}), 0)`
            })
            .from(salesOrdersTable)
            .where(and(inRange, completed))
            .groupBy(
              bucketExpr(salesOrdersTable.createdAt, granularity, timeZone)
            ),
          db
            .select({
              name: salesOrderItemsTable.itemName,
              value: sql<string>`coalesce(sum(${salesOrderItemsTable.total}), 0)`
            })
            .from(salesOrderItemsTable)
            .innerJoin(
              salesOrdersTable,
              eq(salesOrderItemsTable.salesOrderId, salesOrdersTable.id)
            )
            .where(and(inRange, completed))
            .groupBy(salesOrderItemsTable.itemName)
            .orderBy(desc(sql`sum(${salesOrderItemsTable.total})`))
            .limit(8),
          db
            .select({
              category: sql<string>`coalesce(${salesOrderItemsTable.categoryName}, 'Uncategorized')`,
              value: sql<string>`coalesce(sum(${salesOrderItemsTable.total}), 0)`
            })
            .from(salesOrderItemsTable)
            .innerJoin(
              salesOrdersTable,
              eq(salesOrderItemsTable.salesOrderId, salesOrdersTable.id)
            )
            .where(and(inRange, completed))
            .groupBy(salesOrderItemsTable.categoryName)
            .orderBy(desc(sql`sum(${salesOrderItemsTable.total})`)),
          db
            .select({
              tableName: sql<string>`coalesce(${restaurantTablesTable.name}, 'No table')`,
              value: sql<string>`coalesce(sum(${salesOrdersTable.total}), 0)`
            })
            .from(salesOrdersTable)
            .leftJoin(
              restaurantTablesTable,
              eq(salesOrdersTable.tableId, restaurantTablesTable.id)
            )
            .where(and(inRange, completed))
            .groupBy(restaurantTablesTable.name)
            .orderBy(desc(sql`sum(${salesOrdersTable.total})`))
            .limit(8),
          db
            .select({
              avg: sql<string>`coalesce(avg(${orderReviewsTable.rating}), 0)`,
              count: count()
            })
            .from(orderReviewsTable)
            .where(eq(orderReviewsTable.restaurantId, restaurantId)),
          db
            .select({ rating: orderReviewsTable.rating, value: count() })
            .from(orderReviewsTable)
            .where(eq(orderReviewsTable.restaurantId, restaurantId))
            .groupBy(orderReviewsTable.rating)
        ])

        const revenue = toNumber(revenueRow[0]?.value)
        const revenuePrev = toNumber(revenuePrevRow[0]?.value)
        const completedCount = revenueRow[0]?.orders ?? 0
        const ordersCount = ordersRow[0]?.value ?? 0
        const ordersPrev = ordersPrevRow[0]?.value ?? 0
        const ratingMap = new Map(ratingDistRows.map(r => [r.rating, r.value]))

        return {
          role: membership.role,
          canSeeFinancials,
          operational,
          financial: {
            revenue,
            revenueDelta: pctDelta(revenue, revenuePrev),
            orders: ordersCount,
            ordersDelta: pctDelta(ordersCount, ordersPrev),
            averageOrderValue:
              completedCount > 0
                ? roundMoney(
                    money(revenueRow[0]?.value ?? 0).div(completedCount),
                    currencyDigits(restaurant?.currencyCode ?? 'USD')
                  ).toNumber()
                : 0,
            paymentsReceived: toNumber(paymentsRow[0]?.value),
            revenueOverTime: zeroFill(keys, revenueSeriesRows),
            topItemsByRevenue: topItemsRevenueRows.map(r => ({
              name: r.name,
              revenue: toNumber(r.value)
            })),
            revenueByCategory: revenueByCategoryRows.map(r => ({
              category: r.category,
              revenue: toNumber(r.value)
            })),
            topTables: topTablesRows.map(r => ({
              name: r.tableName,
              revenue: toNumber(r.value)
            })),
            rating: {
              average: toNumber(ratingRow[0]?.avg),
              count: ratingRow[0]?.count ?? 0,
              distribution: [5, 4, 3, 2, 1].map(stars => ({
                stars,
                count: ratingMap.get(stars) ?? 0
              }))
            }
          }
        }
      }
    )
  )

/**
 * Plan quota usage for the dashboard panel.
 *
 * Manager-only: staff work orders and have no say over the plan, so the numbers
 * that decide an upgrade are not theirs to see. Separate from the dashboard
 * query because quotas describe the restaurant now, not the selected range.
 */
export const getRestaurantQuotaUsage = authActionClient
  .inputSchema(z.object({ restaurantId: stringValidation }))
  .action(
    withWideEvent(
      'getRestaurantQuotaUsage',
      async ({ parsedInput: { restaurantId }, ctx }) => {
        await assertCanManageRestaurant(restaurantId, ctx.user.id)
        return getPlanUsage(restaurantId)
      }
    )
  )
