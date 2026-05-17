import { and, count, eq, gt, gte, inArray, lt, or } from 'drizzle-orm'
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

type Plan = typeof plansTable.$inferSelect

const getUserActivePlan = async (userId: string) => {
  const sub = await db.query.subscriptionsTable.findFirst({
    where: and(
      eq(subscriptionsTable.userId, userId),
      or(
        eq(subscriptionsTable.status, 'active'),
        eq(subscriptionsTable.status, 'trialing')
      ),
      gt(subscriptionsTable.currentPeriodEnd, new Date())
    ),
    with: {
      plan: true
    }
  })

  return sub?.plan
}

export const getUserActivePlanCached = cache(getUserActivePlan)

const getRestaurantPlan = async (restaurantId: string) => {
  const restaurant = await db.query.restaurantsTable.findFirst({
    where: eq(restaurantsTable.id, restaurantId),
    columns: { ownerId: true }
  })
  if (!restaurant) return
  return await getUserActivePlanCached(restaurant.ownerId)
}

const getRestaurantPlanCached = cache(getRestaurantPlan)

const getRestaurantCount = async (userId: string) => {
  const [row] = await db
    .select({ count: count() })
    .from(restaurantsTable)
    .where(eq(restaurantsTable.ownerId, userId))
  return row?.count || 0
}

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

const getMonthlyOrderCount = async (restaurantId: string) => {
  const now = new Date()
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)
  )
  const monthEnd = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)
  )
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
    throw new Error(
      'No active plan found. Please subscribe to a plan to continue.'
    )
  }
}

export async function assertRestaurantQuota(userId: string, adding = 1) {
  const plan = await getUserActivePlanCached(userId)
  planRequired(plan)
  if (plan.maxRestaurants < 0) return
  const current = await getRestaurantCount(userId)
  if (current + adding > plan.maxRestaurants) {
    throw new Error(
      `Your ${plan.name} plan allows up to ${plan.maxRestaurants} restaurant${
        plan.maxRestaurants === 1 ? '' : 's'
      }. Upgrade your plan to add more.`
    )
  }
}

export async function assertTableQuota(restaurantId: string, adding = 1) {
  const plan = await getRestaurantPlanCached(restaurantId)
  planRequired(plan)
  if (plan.maxTablesPerRestaurant < 0) return
  const current = await getTableCount(restaurantId)
  if (current + adding > plan.maxTablesPerRestaurant) {
    throw new Error(
      `Your ${plan.name} plan allows up to ${plan.maxTablesPerRestaurant} tables per restaurant. Upgrade your plan to add more.`
    )
  }
}

export async function assertMenuItemQuota(restaurantId: string, adding = 1) {
  const plan = await getRestaurantPlanCached(restaurantId)
  planRequired(plan)
  if (plan.maxMenuItems < 0) return
  const current = await getMenuItemCount(restaurantId)
  if (current + adding > plan.maxMenuItems) {
    throw new Error(
      `Your ${plan.name} plan allows up to ${plan.maxMenuItems} menu items per restaurant. Upgrade your plan to add more.`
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
    throw new Error(
      `Your ${plan.name} plan allows up to ${categoryLimit} menu categories per restaurant. Upgrade your plan to add more.`
    )
  }
}

export async function assertStaffQuota(restaurantId: string, adding = 1) {
  const plan = await getRestaurantPlanCached(restaurantId)
  planRequired(plan)
  if (plan.maxStaffUsers < 0) return
  const current = await getStaffCount(restaurantId)
  if (current + adding > plan.maxStaffUsers) {
    throw new Error(
      `Your ${plan.name} plan allows up to ${plan.maxStaffUsers} staff users per restaurant. Upgrade your plan to add more.`
    )
  }
}

export async function assertOrderQuota(restaurantId: string, adding = 1) {
  const plan = await getRestaurantPlanCached(restaurantId)
  planRequired(plan)
  if (plan.maxOrdersPerMonth < 0) return
  const current = await getMonthlyOrderCount(restaurantId)
  if (current + adding > plan.maxOrdersPerMonth) {
    throw new Error(
      `This restaurant has reached its monthly order limit of ${plan.maxOrdersPerMonth}. Please try again next month or upgrade your plan for a higher limit.`
    )
  }
}
