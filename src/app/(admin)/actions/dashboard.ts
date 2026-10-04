'use server'

import { and, count, desc, eq, gte, inArray, lt } from 'drizzle-orm'
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { db } from '~/db'
import {
  contactLeadsTable,
  plansTable,
  restaurantsTable,
  salesOrdersTable,
  subscriptionsTable,
  supportTicketsTable,
  usersTable
} from '~/db/schema'
import {
  assertDashboardDateRangeInput,
  bucketExpr,
  buildBucketKeys,
  getGranularity,
  getPreviousRange,
  pctDelta,
  zeroFill
} from '~/lib/dashboard-metrics'
import { activePlanAssignmentWhere } from '~/lib/plan-assignments'
import { adminActionClient, withWideEvent } from '~/lib/safe-action'
import { withDashboardDateRange } from '~/lib/validations'

/**
 * The admin dashboard spans every restaurant, so no single local timezone
 * applies. Bucket it in UTC and keep both sides of the join explicit.
 */
const PLATFORM_TIME_ZONE = 'UTC'

const OPEN_TICKET_STATUSES = [
  'open',
  'in_progress',
  'waiting_customer'
] as const

async function rangeCount(
  table: PgTable,
  column: PgColumn,
  from: Date,
  to: Date
): Promise<number> {
  const [row] = await db
    .select({ value: count() })
    .from(table)
    .where(and(gte(column, from), lt(column, to)))
  return row?.value ?? 0
}

export const getAdminDashboard = adminActionClient
  .inputSchema(
    withDashboardDateRange(
      z.object({
        from: z.coerce.date(),
        to: z.coerce.date()
      })
    )
  )
  .action(
    withWideEvent(
      'getAdminDashboard',
      async ({ parsedInput: { from, to } }) => {
        assertDashboardDateRangeInput(from, to, PLATFORM_TIME_ZONE)
        const now = new Date()
        const granularity = getGranularity(from, to, PLATFORM_TIME_ZONE)
        const keys = buildBucketKeys(from, to, granularity, PLATFORM_TIME_ZONE)
        const prev = getPreviousRange(from, to, PLATFORM_TIME_ZONE)

        const [
          totalUsersRow,
          totalRestaurantsRow,
          assignedRestaurantsRow,
          openTicketsRow,
          newUsers,
          newUsersPrev,
          newRestaurants,
          newRestaurantsPrev,
          newLeads,
          newLeadsPrev
        ] = await Promise.all([
          db.select({ value: count() }).from(usersTable),
          db.select({ value: count() }).from(restaurantsTable),
          db
            .select({ value: count() })
            .from(subscriptionsTable)
            .where(activePlanAssignmentWhere(now)),
          db
            .select({ value: count() })
            .from(supportTicketsTable)
            .where(
              inArray(supportTicketsTable.status, [...OPEN_TICKET_STATUSES])
            ),
          rangeCount(usersTable, usersTable.createdAt, from, to),
          rangeCount(usersTable, usersTable.createdAt, prev.from, prev.to),
          rangeCount(restaurantsTable, restaurantsTable.createdAt, from, to),
          rangeCount(
            restaurantsTable,
            restaurantsTable.createdAt,
            prev.from,
            prev.to
          ),
          rangeCount(contactLeadsTable, contactLeadsTable.createdAt, from, to),
          rangeCount(
            contactLeadsTable,
            contactLeadsTable.createdAt,
            prev.from,
            prev.to
          )
        ])

        const [signupRows, restaurantRows, orderRows] = await Promise.all([
          db
            .select({
              bucket: bucketExpr(
                usersTable.createdAt,
                granularity,
                PLATFORM_TIME_ZONE
              ),
              value: count()
            })
            .from(usersTable)
            .where(
              and(gte(usersTable.createdAt, from), lt(usersTable.createdAt, to))
            )
            .groupBy(
              bucketExpr(usersTable.createdAt, granularity, PLATFORM_TIME_ZONE)
            ),
          db
            .select({
              bucket: bucketExpr(
                restaurantsTable.createdAt,
                granularity,
                PLATFORM_TIME_ZONE
              ),
              value: count()
            })
            .from(restaurantsTable)
            .where(
              and(
                gte(restaurantsTable.createdAt, from),
                lt(restaurantsTable.createdAt, to)
              )
            )
            .groupBy(
              bucketExpr(
                restaurantsTable.createdAt,
                granularity,
                PLATFORM_TIME_ZONE
              )
            ),
          db
            .select({
              bucket: bucketExpr(
                salesOrdersTable.createdAt,
                granularity,
                PLATFORM_TIME_ZONE
              ),
              value: count()
            })
            .from(salesOrdersTable)
            .where(
              and(
                eq(salesOrdersTable.isDemo, false),
                gte(salesOrdersTable.createdAt, from),
                lt(salesOrdersTable.createdAt, to)
              )
            )
            .groupBy(
              bucketExpr(
                salesOrdersTable.createdAt,
                granularity,
                PLATFORM_TIME_ZONE
              )
            )
        ])

        const [restaurantsByPlanRows, ticketStatusRows, topRestaurantRows] =
          await Promise.all([
            db
              .select({
                plan: plansTable.name,
                value: count()
              })
              .from(subscriptionsTable)
              .innerJoin(
                plansTable,
                eq(subscriptionsTable.planId, plansTable.id)
              )
              .where(activePlanAssignmentWhere(now))
              .groupBy(plansTable.name),
            db
              .select({
                status: supportTicketsTable.status,
                value: count()
              })
              .from(supportTicketsTable)
              .groupBy(supportTicketsTable.status),
            db
              .select({
                id: restaurantsTable.id,
                name: restaurantsTable.name,
                value: count()
              })
              .from(salesOrdersTable)
              .innerJoin(
                restaurantsTable,
                eq(salesOrdersTable.restaurantId, restaurantsTable.id)
              )
              .where(
                and(
                  eq(salesOrdersTable.isDemo, false),
                  gte(salesOrdersTable.createdAt, from),
                  lt(salesOrdersTable.createdAt, to)
                )
              )
              .groupBy(restaurantsTable.id, restaurantsTable.name)
              .orderBy(desc(count()))
              .limit(8)
          ])

        const [
          recentSignups,
          recentPlanAssignments,
          recentTickets,
          recentLeads
        ] = await Promise.all([
          db
            .select({
              id: usersTable.id,
              name: usersTable.name,
              email: usersTable.email,
              createdAt: usersTable.createdAt
            })
            .from(usersTable)
            .orderBy(desc(usersTable.createdAt))
            .limit(6),
          db
            .select({
              id: subscriptionsTable.id,
              startedAt: subscriptionsTable.startedAt,
              endsAt: subscriptionsTable.endsAt,
              restaurantName: restaurantsTable.name,
              planName: plansTable.name
            })
            .from(subscriptionsTable)
            .innerJoin(
              restaurantsTable,
              eq(subscriptionsTable.restaurantId, restaurantsTable.id)
            )
            .innerJoin(plansTable, eq(subscriptionsTable.planId, plansTable.id))
            .orderBy(desc(subscriptionsTable.startedAt))
            .limit(6),
          db
            .select({
              id: supportTicketsTable.id,
              ticketNumber: supportTicketsTable.ticketNumber,
              subject: supportTicketsTable.subject,
              status: supportTicketsTable.status,
              priority: supportTicketsTable.priority,
              createdAt: supportTicketsTable.createdAt
            })
            .from(supportTicketsTable)
            .where(
              inArray(supportTicketsTable.status, [...OPEN_TICKET_STATUSES])
            )
            .orderBy(desc(supportTicketsTable.createdAt))
            .limit(6),
          db
            .select({
              id: contactLeadsTable.id,
              name: contactLeadsTable.name,
              email: contactLeadsTable.email,
              subject: contactLeadsTable.subject,
              createdAt: contactLeadsTable.createdAt
            })
            .from(contactLeadsTable)
            .orderBy(desc(contactLeadsTable.createdAt))
            .limit(6)
        ])

        return {
          kpis: {
            totalUsers: totalUsersRow[0]?.value ?? 0,
            newUsers,
            newUsersDelta: pctDelta(newUsers, newUsersPrev),
            totalRestaurants: totalRestaurantsRow[0]?.value ?? 0,
            newRestaurants,
            newRestaurantsDelta: pctDelta(newRestaurants, newRestaurantsPrev),
            assignedRestaurants: assignedRestaurantsRow[0]?.value ?? 0,
            openTickets: openTicketsRow[0]?.value ?? 0,
            newLeads,
            newLeadsDelta: pctDelta(newLeads, newLeadsPrev)
          },
          charts: {
            signups: zeroFill(keys, signupRows),
            restaurants: zeroFill(keys, restaurantRows),
            orderVolume: zeroFill(keys, orderRows),
            restaurantsByPlan: restaurantsByPlanRows.map(row => ({
              plan: row.plan,
              count: row.value
            })),
            ticketsByStatus: ticketStatusRows.map(row => ({
              status: row.status,
              count: row.value
            })),
            topRestaurants: topRestaurantRows.map(row => ({
              name: row.name,
              orders: row.value
            }))
          },
          lists: {
            recentSignups,
            recentPlanAssignments: recentPlanAssignments.map(assignment => ({
              ...assignment,
              isActive:
                assignment.startedAt !== null &&
                assignment.startedAt.getTime() <= now.getTime() &&
                (!assignment.endsAt ||
                  assignment.endsAt.getTime() > now.getTime())
            })),
            recentTickets,
            recentLeads
          }
        }
      }
    )
  )
