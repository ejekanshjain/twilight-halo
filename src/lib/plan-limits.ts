import 'server-only'

import { and, count, desc, eq, gt, gte, inArray, lt, sum } from 'drizzle-orm'
import { cache } from 'react'
import { db } from '~/db'
import {
  fileUploadsTable,
  menuCategoriesTable,
  menuItemsTable,
  plansTable,
  restaurantInvitationsTable,
  restaurantsTable,
  restaurantTablesTable,
  restaurantUsersTable,
  salesOrdersTable,
  subscriptionsTable
} from '~/db/schema'
import { AppError, AppErrorCode } from '~/lib/errors'
import { activePlanAssignmentWhere } from '~/lib/plan-assignments'
import {
  formatStorageSize,
  megabytesToBytes,
  menuCategoryLimit,
  type PlanUsageMetric
} from '~/lib/plan-usage'
import { startOfMonthInTimeZone } from '~/lib/timezone'

type Plan = typeof plansTable.$inferSelect

const getRestaurantPlan = async (restaurantId: string) => {
  const sub = await db.query.subscriptionsTable.findFirst({
    where: and(
      eq(subscriptionsTable.restaurantId, restaurantId),
      activePlanAssignmentWhere()
    ),
    orderBy: [desc(subscriptionsTable.startedAt)],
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
    .where(
      and(
        eq(restaurantTablesTable.restaurantId, restaurantId),
        eq(restaurantTablesTable.isActive, true)
      )
    )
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
 * Pending admin/staff invitations that still reserve a seat.
 * Expired rows free the seat even while status stays pending.
 */
const getPendingStaffInvitationCount = async (restaurantId: string) => {
  const [row] = await db
    .select({ count: count() })
    .from(restaurantInvitationsTable)
    .where(
      and(
        eq(restaurantInvitationsTable.restaurantId, restaurantId),
        eq(restaurantInvitationsTable.status, 'pending'),
        inArray(restaurantInvitationsTable.role, ['admin', 'staff']),
        gt(restaurantInvitationsTable.expiresAt, new Date())
      )
    )
  return row?.count || 0
}

/** Joined staff plus unexpired pending invites, matching assertStaffQuota. */
const getStaffSeatUsage = async (restaurantId: string) => {
  const [staff, pending] = await Promise.all([
    getStaffCount(restaurantId),
    getPendingStaffInvitationCount(restaurantId)
  ])
  return staff + pending
}

const getStorageUsageBytes = async (restaurantId: string) => {
  const [row] = await db
    .select({ total: sum(fileUploadsTable.size) })
    .from(fileUploadsTable)
    .where(eq(fileUploadsTable.restaurantId, restaurantId))
  return Number(row?.total ?? 0)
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
  const categoryLimit = menuCategoryLimit(plan.maxMenuItems)
  if (current + adding > categoryLimit) {
    throw new AppError(
      AppErrorCode.QUOTA_EXCEEDED,
      quotaExceededMessage(plan, categoryLimit, 'menu categories'),
      { resource: 'menu_categories', limit: categoryLimit }
    )
  }
}

const assertStaffSeatFree = async (
  restaurantId: string,
  getUsedSeats: (restaurantId: string) => Promise<number>
) => {
  const plan = await getRestaurantPlanCached(restaurantId)
  planRequired(plan)
  if (plan.maxStaffUsers < 0) return
  const used = await getUsedSeats(restaurantId)
  if (used + 1 > plan.maxStaffUsers) {
    throw new AppError(
      AppErrorCode.QUOTA_EXCEEDED,
      quotaExceededMessage(plan, plan.maxStaffUsers, 'staff users'),
      { resource: 'staff', limit: plan.maxStaffUsers }
    )
  }
}

/** Call before inviting: pending invitations reserve seats. */
export const assertStaffQuota = (restaurantId: string) =>
  assertStaffSeatFree(restaurantId, getStaffSeatUsage)

/**
 * Call before accepting an invitation. Counts joined staff only, because the
 * invitation already reserved the seat it is about to fill.
 */
export const assertCanJoinStaff = (restaurantId: string) =>
  assertStaffSeatFree(restaurantId, getStaffCount)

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

/**
 * Ensures the restaurant has room for `addingBytes` under its plan storage cap.
 *
 * Call before minting a presigned upload URL. Usage includes temp uploads.
 */
export async function assertStorageQuota(
  restaurantId: string,
  addingBytes = 0
) {
  const plan = await getRestaurantPlanCached(restaurantId)
  planRequired(plan)
  if (plan.maxStorageMb < 0) return

  const limitBytes = megabytesToBytes(plan.maxStorageMb)
  const current = await getStorageUsageBytes(restaurantId)
  if (current + addingBytes > limitBytes) {
    throw new AppError(
      AppErrorCode.QUOTA_EXCEEDED,
      `Your ${plan.name} plan allows up to ${formatStorageSize(limitBytes)} of file storage. Upgrade your plan to add more.`,
      { resource: 'storage', limit: plan.maxStorageMb }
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

/** Assert the restaurant's plan lets AI tools read its data over MCP. */
export async function assertAiToolsEnabled(restaurantId: string) {
  const plan = await getRestaurantPlanCached(restaurantId)
  planRequired(plan)
  if (!plan.enableAiTools) {
    throw new AppError(
      AppErrorCode.FEATURE_NOT_INCLUDED,
      featureNotIncludedMessage(
        plan,
        'AI tool access',
        'connect ChatGPT, Claude, and other AI tools'
      ),
      { feature: 'ai_tools' }
    )
  }
  return plan
}

/**
 * Current usage against every quota the plan enforces.
 *
 * Reads the same counters the `assert*Quota` functions do, so the figures an
 * owner sees are the ones that decide whether the next order or upload is
 * allowed. Returns `null` when no plan assignment is active.
 */
export async function getPlanUsage(restaurantId: string): Promise<{
  planName: string
  metrics: PlanUsageMetric[]
} | null> {
  const plan = await getRestaurantPlanCached(restaurantId)
  if (!plan) return null

  const [orders, tables, menuItems, menuCategories, staff, storageBytes] =
    await Promise.all([
      getMonthlyOrderCount(restaurantId),
      getTableCount(restaurantId),
      getMenuItemCount(restaurantId),
      getMenuCategoryCount(restaurantId),
      getStaffSeatUsage(restaurantId),
      getStorageUsageBytes(restaurantId)
    ])

  return {
    planName: plan.name,
    metrics: [
      {
        key: 'orders',
        used: orders,
        limit: plan.maxOrdersPerMonth,
        unit: 'count'
      },
      { key: 'tables', used: tables, limit: plan.maxTables, unit: 'count' },
      {
        key: 'menuItems',
        used: menuItems,
        limit: plan.maxMenuItems,
        unit: 'count'
      },
      {
        key: 'menuCategories',
        used: menuCategories,
        limit: menuCategoryLimit(plan.maxMenuItems),
        unit: 'count'
      },
      { key: 'staff', used: staff, limit: plan.maxStaffUsers, unit: 'count' },
      {
        key: 'storage',
        used: storageBytes,
        limit:
          plan.maxStorageMb < 0
            ? plan.maxStorageMb
            : megabytesToBytes(plan.maxStorageMb),
        unit: 'bytes'
      }
    ]
  }
}
