'use server'

import {
  and,
  count,
  desc,
  eq,
  gte,
  inArray,
  isNotNull,
  lt,
  sql
} from 'drizzle-orm'
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core'
import { z } from 'zod'
import { db } from '~/db'
import {
  contactLeadsTable,
  planPricesTable,
  plansTable,
  restaurantsTable,
  salesOrdersTable,
  subscriptionInvoicesTable,
  subscriptionsTable,
  supportTicketsTable,
  usersTable
} from '~/db/schema'
import {
  bucketExpr,
  buildBucketKeys,
  getGranularity,
  getPreviousRange,
  pctDelta,
  toNumber,
  zeroFill
} from '~/lib/dashboard-metrics'
import { adminActionClient } from '~/lib/safe-action'

const ACTIVE_SUB_STATUSES = ['active', 'trialing'] as const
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
    z.object({
      from: z.coerce.date(),
      to: z.coerce.date()
    })
  )
  .action(async ({ parsedInput: { from, to }, ctx }) => {
    const isSuperAdmin = ctx.isSuperAdmin
    const granularity = getGranularity(from, to)
    const keys = buildBucketKeys(from, to, granularity)
    const prev = getPreviousRange(from, to)

    const [
      totalUsersRow,
      totalRestaurantsRow,
      activeSubsRow,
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
        .where(inArray(subscriptionsTable.status, [...ACTIVE_SUB_STATUSES])),
      db
        .select({ value: count() })
        .from(supportTicketsTable)
        .where(inArray(supportTicketsTable.status, [...OPEN_TICKET_STATUSES])),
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

    // ---- Time series (zero-filled) ----
    const [signupRows, restaurantRows, orderRows] = await Promise.all([
      db
        .select({
          bucket: bucketExpr(usersTable.createdAt, granularity),
          value: count()
        })
        .from(usersTable)
        .where(
          and(gte(usersTable.createdAt, from), lt(usersTable.createdAt, to))
        )
        .groupBy(bucketExpr(usersTable.createdAt, granularity)),
      db
        .select({
          bucket: bucketExpr(restaurantsTable.createdAt, granularity),
          value: count()
        })
        .from(restaurantsTable)
        .where(
          and(
            gte(restaurantsTable.createdAt, from),
            lt(restaurantsTable.createdAt, to)
          )
        )
        .groupBy(bucketExpr(restaurantsTable.createdAt, granularity)),
      db
        .select({
          bucket: bucketExpr(salesOrdersTable.createdAt, granularity),
          value: count()
        })
        .from(salesOrdersTable)
        .where(
          and(
            gte(salesOrdersTable.createdAt, from),
            lt(salesOrdersTable.createdAt, to)
          )
        )
        .groupBy(bucketExpr(salesOrdersTable.createdAt, granularity))
    ])

    // ---- Breakdowns ----
    const [subStatusRows, subsByPlanRows, ticketStatusRows, topRestaurantRows] =
      await Promise.all([
        db
          .select({
            status: subscriptionsTable.status,
            value: count()
          })
          .from(subscriptionsTable)
          .groupBy(subscriptionsTable.status),
        db
          .select({
            plan: plansTable.name,
            value: count()
          })
          .from(subscriptionsTable)
          .innerJoin(plansTable, eq(subscriptionsTable.planId, plansTable.id))
          .where(inArray(subscriptionsTable.status, [...ACTIVE_SUB_STATUSES]))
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
              gte(salesOrdersTable.createdAt, from),
              lt(salesOrdersTable.createdAt, to)
            )
          )
          .groupBy(restaurantsTable.id, restaurantsTable.name)
          .orderBy(desc(count()))
          .limit(8)
      ])

    // ---- Recent activity lists ----
    const [recentSignups, recentSubscriptions, recentTickets, recentLeads] =
      await Promise.all([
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
            status: subscriptionsTable.status,
            createdAt: subscriptionsTable.createdAt,
            restaurantName: restaurantsTable.name,
            planName: plansTable.name
          })
          .from(subscriptionsTable)
          .leftJoin(
            restaurantsTable,
            eq(subscriptionsTable.restaurantId, restaurantsTable.id)
          )
          .leftJoin(plansTable, eq(subscriptionsTable.planId, plansTable.id))
          .orderBy(desc(subscriptionsTable.createdAt))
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
          .where(inArray(supportTicketsTable.status, [...OPEN_TICKET_STATUSES]))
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

    // ---- Superadmin-only financials ----
    let mrrByCurrency: Array<{ currency: string; amount: number }> | null = null
    let revenueByCurrency: {
      currencies: string[]
      series: Array<Record<string, string | number>>
      totalsByCurrency: Array<{ currency: string; amount: number }>
    } | null = null

    if (isSuperAdmin) {
      const [mrrRows, revenueRows] = await Promise.all([
        db
          .select({
            currency: planPricesTable.currencyCode,
            cycle: planPricesTable.cycle,
            amount: planPricesTable.amountInSmallestUnit
          })
          .from(subscriptionsTable)
          .innerJoin(
            planPricesTable,
            eq(subscriptionsTable.priceId, planPricesTable.id)
          )
          .where(inArray(subscriptionsTable.status, [...ACTIVE_SUB_STATUSES])),
        db
          .select({
            bucket: bucketExpr(subscriptionInvoicesTable.paidAt, granularity),
            currency: subscriptionInvoicesTable.currencyCode,
            amount: sql<string>`coalesce(sum(${subscriptionInvoicesTable.totalAmountInSmallestUnit}), 0)`
          })
          .from(subscriptionInvoicesTable)
          .where(
            and(
              isNotNull(subscriptionInvoicesTable.paidAt),
              gte(subscriptionInvoicesTable.paidAt, from),
              lt(subscriptionInvoicesTable.paidAt, to)
            )
          )
          .groupBy(
            bucketExpr(subscriptionInvoicesTable.paidAt, granularity),
            subscriptionInvoicesTable.currencyCode
          )
      ])

      // MRR: normalise annual plans to a monthly figure, group by currency.
      const mrrMap = new Map<string, number>()
      for (const r of mrrRows) {
        const monthly = r.cycle === 'annual' ? r.amount / 12 : r.amount
        mrrMap.set(r.currency, (mrrMap.get(r.currency) ?? 0) + monthly / 100)
      }
      mrrByCurrency = [...mrrMap.entries()]
        .map(([currency, amount]) => ({ currency, amount }))
        .sort((a, b) => b.amount - a.amount)

      // Pivot paid-invoice revenue into a per-currency multi-series shape.
      const currencies = [...new Set(revenueRows.map(r => r.currency))].sort()
      const byBucket = new Map<string, Record<string, number>>()
      const totals = new Map<string, number>()
      for (const r of revenueRows) {
        const amt = toNumber(r.amount) / 100
        if (!byBucket.has(r.bucket)) byBucket.set(r.bucket, {})
        byBucket.get(r.bucket)![r.currency] = amt
        totals.set(r.currency, (totals.get(r.currency) ?? 0) + amt)
      }
      revenueByCurrency = {
        currencies,
        series: keys.map(date => {
          const row: Record<string, string | number> = { date }
          for (const c of currencies) row[c] = byBucket.get(date)?.[c] ?? 0
          return row
        }),
        totalsByCurrency: currencies.map(currency => ({
          currency,
          amount: totals.get(currency) ?? 0
        }))
      }
    }

    return {
      isSuperAdmin,
      kpis: {
        totalUsers: totalUsersRow[0]?.value ?? 0,
        newUsers,
        newUsersDelta: pctDelta(newUsers, newUsersPrev),
        totalRestaurants: totalRestaurantsRow[0]?.value ?? 0,
        newRestaurants,
        newRestaurantsDelta: pctDelta(newRestaurants, newRestaurantsPrev),
        activeSubscriptions: activeSubsRow[0]?.value ?? 0,
        openTickets: openTicketsRow[0]?.value ?? 0,
        newLeads,
        newLeadsDelta: pctDelta(newLeads, newLeadsPrev),
        mrrByCurrency
      },
      charts: {
        signups: zeroFill(keys, signupRows),
        restaurants: zeroFill(keys, restaurantRows),
        orderVolume: zeroFill(keys, orderRows),
        subscriptionStatus: subStatusRows.map(r => ({
          status: r.status,
          count: r.value
        })),
        subsByPlan: subsByPlanRows.map(r => ({
          plan: r.plan,
          count: r.value
        })),
        ticketsByStatus: ticketStatusRows.map(r => ({
          status: r.status,
          count: r.value
        })),
        topRestaurants: topRestaurantRows.map(r => ({
          name: r.name,
          orders: r.value
        })),
        revenueByCurrency
      },
      lists: {
        recentSignups,
        recentSubscriptions,
        recentTickets,
        recentLeads
      }
    }
  })
