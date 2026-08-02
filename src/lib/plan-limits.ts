import 'server-only'

import { and, count, eq, gte, inArray, lt } from 'drizzle-orm'
import { cache } from 'react'
import { db } from '~/db'
import {
  menuCategoriesTable,
  menuItemsTable,
  plansTable,
  restaurantsTable,
  restaurantTablesTable,
  restaurantUsersTable,
  salesOrdersTable,
  subscriptionsTable
} from '~/db/schema'
import { AppError, AppErrorCode } from '~/lib/errors'
import { activePlanAssignmentWhere } from '~/lib/plan-assignments'
import { startOfMonthInTimeZone } from '~/lib/timezone'

type Plan = typeof plansTable.$inferSelect

const getRestaurantPlan = async (restaurantId: string) => {
  const sub = await db.query.subscriptionsTable.findFirst({
    where: and(
      eq(subscriptionsTable.restaurantId, restaurantId),
      activePlanAssignmentWhere()
    ),
    with: {
      plan: true
    }
  })

  return sub?.plan
}

export const getRestaurantPlanCached = cache(getRestaurantPlan)

const getTableCount = async (restaurantId: string) => {
  const [row] = await db
    .select({ count: count() })
    .from(restaurantTablesTable)
    .where(eq(restaurantTablesTable.restaurantId, restaurantId))
  return row?.count || 0
}

const getMenuItemCount = async (restaurantId: string) => {
  const [row] = await db
    .select({ count: count() })
    .from(menuItemsTable)
    .where(eq(menuItemsTable.restaurantId, restaurantId))
  return row?.count || 0
}

const getMenuCategoryCount = async (restaurantId: string) => {
  const [row] = await db
    .select({ count: count() })
    .from(menuCategoriesTable)
    .where(eq(menuCategoriesTable.restaurantId, restaurantId))
  return row?.count || 0
}

const getStaffCount = async (restaurantId: string) => {
  const [row] = await db
    .select({ count: count() })
    .from(restaurantUsersTable)
    .where(
      and(
        eq(restaurantUsersTable.restaurantId, restaurantId),
        inArray(restaurantUsersTable.role, ['admin', 'staff'])
      )
    )
  return row?.count || 0
}

/**
 * Orders placed so far in the restaurant's current calendar month.
 *
 * The month turns over at the restaurant's local midnight, so a quota does not
 * reset mid-service for anyone whose zone differs from the server's.
 */
const getMonthlyOrderCount = async (restaurantId: string) => {
  const restaurant = await db.query.restaurantsTable.findFirst({
    where: eq(restaurantsTable.id, restaurantId),
    columns: { timezone: true }
  })
  const timeZone = restaurant?.timezone ?? 'UTC'

  const monthStart = startOfMonthInTimeZone(new Date(), timeZone)
  const monthEnd = startOfMonthInTimeZone(
    // 46 days clears the longest month and never reaches the one after, so
    // this always lands inside the following month.
    new Date(monthStart.getTime() + 46 * 86_400_000),
    timeZone
  )

  // Cancelled orders still count, deliberately. Only staff can cancel, so excluding them would hand every restaurant unlimited ordering on the cheapest.
  // exploit: place the order, serve it, cancel it, and the quota never moves.
  const [row] = await db
    .select({ count: count() })
    .from(salesOrdersTable)
    .where(
      and(
        eq(salesOrdersTable.restaurantId, restaurantId),
        gte(salesOrdersTable.createdAt, monthStart),
        lt(salesOrdersTable.createdAt, monthEnd)
      )
    )
  return row?.count || 0
}

export function planRequired(plan?: Plan): asserts plan is Plan {
  if (!plan) {
    throw new AppError(
      AppErrorCode.FEATURE_NOT_INCLUDED,
      'No active plan found. Please subscribe to a plan to continue.'
    )
  }
}

function quotaExceededMessage(plan: Plan, limit: number, unit: string) {
  return `Your ${plan.name} plan allows up to ${limit} ${unit}. Upgrade your plan to add more.`
}

function featureNotIncludedMessage(
  plan: Plan,
  feature: string,
  action: string
) {
  return `Your ${plan.name} plan does not include ${feature}. Upgrade your plan to ${action}.`
}

export async function assertTableQuota(restaurantId: string, adding = 1) {
  const plan = await getRestaurantPlanCached(restaurantId)
  planRequired(plan)
  if (plan.maxTables < 0) return
  const current = await getTableCount(restaurantId)
  if (current + adding > plan.maxTables) {
    throw new AppError(
      AppErrorCode.QUOTA_EXCEEDED,
      quotaExceededMessage(plan, plan.maxTables, 'tables'),
      { resource: 'tables', limit: plan.maxTables }
    )
  }
}

export async function assertMenuItemQuota(restaurantId: string, adding = 1) {
  const plan = await getRestaurantPlanCached(restaurantId)
  planRequired(plan)
  if (plan.maxMenuItems < 0) return
  const current = await getMenuItemCount(restaurantId)
  if (current + adding > plan.maxMenuItems) {
    throw new AppError(
      AppErrorCode.QUOTA_EXCEEDED,
      quotaExceededMessage(plan, plan.maxMenuItems, 'menu items'),
      { resource: 'menu_items', limit: plan.maxMenuItems }
    )
  }
}

export async function assertMenuCategoriesQuota(
  restaurantId: string,
  adding = 1
) {
  const plan = await getRestaurantPlanCached(restaurantId)
  planRequired(plan)
  if (plan.maxMenuItems < 0) return
  const current = await getMenuCategoryCount(restaurantId)
  const categoryLimit = Math.ceil(plan.maxMenuItems / 4)
  if (current + adding > categoryLimit) {
    throw new AppError(
      AppErrorCode.QUOTA_EXCEEDED,
      quotaExceededMessage(plan, categoryLimit, 'menu categories'),
      { resource: 'menu_categories', limit: categoryLimit }
    )
  }
}

export async function assertStaffQuota(restaurantId: string, adding = 1) {
  const plan = await getRestaurantPlanCached(restaurantId)
  planRequired(plan)
  if (plan.maxStaffUsers < 0) return
  const current = await getStaffCount(restaurantId)
  if (current + adding > plan.maxStaffUsers) {
    throw new AppError(
      AppErrorCode.QUOTA_EXCEEDED,
      quotaExceededMessage(plan, plan.maxStaffUsers, 'staff users'),
      { resource: 'staff', limit: plan.maxStaffUsers }
    )
  }
}

export async function assertOrderQuota(restaurantId: string, adding = 1) {
  const plan = await getRestaurantPlanCached(restaurantId)
  planRequired(plan)
  if (plan.maxOrdersPerMonth < 0) return
  const current = await getMonthlyOrderCount(restaurantId)
  if (current + adding > plan.maxOrdersPerMonth) {
    throw new AppError(
      AppErrorCode.QUOTA_EXCEEDED,
      `This restaurant hit its monthly limit of ${plan.maxOrdersPerMonth} orders. Upgrade your plan to raise it.`,
      { resource: 'orders', limit: plan.maxOrdersPerMonth }
    )
  }
}

export async function assertInvoicingEnabled(restaurantId: string) {
  const plan = await getRestaurantPlanCached(restaurantId)
  planRequired(plan)
  if (!plan.enableInvoicing) {
    throw new AppError(
      AppErrorCode.FEATURE_NOT_INCLUDED,
      featureNotIncludedMessage(
        plan,
        'invoicing',
        'generate invoices and record payments'
      ),
      { feature: 'invoicing' }
    )
  }
  return plan
}
