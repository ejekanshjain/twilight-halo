import 'server-only'

import { and, eq, inArray } from 'drizzle-orm'
import { db } from '~/db'
import { restaurantUsersTable } from '~/db/schema'
import { AppError, AppErrorCode } from './errors'
import type { RestaurantRole } from './rbac'

/**
 * Look up the caller's membership in a restaurant. Returns null if the user
 * has no membership row for that restaurant.
 */
export async function getMembership(restaurantId: string, userId: string) {
  return db.query.restaurantUsersTable.findFirst({
    where: and(
      eq(restaurantUsersTable.restaurantId, restaurantId),
      eq(restaurantUsersTable.userId, userId)
    ),
    columns: { id: true, role: true }
  })
}

/**
 * Assert the caller is a member of the restaurant (any role).
 * Throws {@link AppError} with code FORBIDDEN otherwise.
 */
export async function assertMember(restaurantId: string, userId: string) {
  const membership = await getMembership(restaurantId, userId)
  if (!membership) {
    throw new AppError(
      AppErrorCode.FORBIDDEN,
      'You do not have access to this restaurant.'
    )
  }
  return membership
}

/**
 * Assert the caller has one of the allowed roles in the restaurant.
 * Throws if there is no membership at all, or the role is not allowed.
 */
export async function assertRole(
  restaurantId: string,
  userId: string,
  allowedRoles: ReadonlyArray<RestaurantRole>
) {
  const membership = await db.query.restaurantUsersTable.findFirst({
    where: and(
      eq(restaurantUsersTable.restaurantId, restaurantId),
      eq(restaurantUsersTable.userId, userId),
      inArray(restaurantUsersTable.role, allowedRoles as any[])
    ),
    columns: { id: true, role: true }
  })
  if (!membership) {
    throw new AppError(
      AppErrorCode.FORBIDDEN,
      'You do not have permission to perform this action.'
    )
  }
  return membership
}

/**
 * Assert the caller can manage restaurant resources (owner or admin).
 * Use this for write operations on menu items, categories, tables, etc.
 */
export function assertCanManageRestaurant(
  restaurantId: string,
  userId: string
) {
  return assertRole(restaurantId, userId, ['owner', 'admin'])
}

/**
 * Assert the caller can perform staff operations (owner, admin, or staff).
 * Use this for things like updating order status.
 */
export function assertCanOperateRestaurant(
  restaurantId: string,
  userId: string
) {
  return assertRole(restaurantId, userId, ['owner', 'admin', 'staff'])
}
