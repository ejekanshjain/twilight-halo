/**
 * Centralized RBAC predicates for restaurant-scoped roles.
 *
 * The role hierarchy is:
 *   - owner: exactly one per restaurant (the user matching restaurants.ownerId).
 *           Can transfer ownership and delete the restaurant.
 *   - admin: restaurant manager. Same powers as owner *except* ownership
 *           transfer and restaurant deletion.
 *   - staff: operational only. Can use menu/tables/orders but not settings,
 *           billing, or member management.
 */

export type RestaurantRole = 'owner' | 'admin' | 'staff'

/** Roles that can be assigned to a member (everything except owner - */
/** ownership is conferred only via creation or transfer). */
export const ASSIGNABLE_ROLES = ['admin', 'staff'] as const

/** True for owner and admin - i.e. "manager" tier roles. */
export function isManagerRole(role: string | null | undefined): boolean {
  return role === 'owner' || role === 'admin'
}

/** Only the owner can transfer ownership or delete a restaurant. */
export function isOwnerRole(role: string | null | undefined): boolean {
  return role === 'owner'
}

/** Owner + admin can manage members, billing, settings. */
export const canManageMembers = isManagerRole
export const canManageBilling = isManagerRole
export const canManageSettings = isManagerRole

export function roleArticle(role: RestaurantRole | string): string {
  switch (role) {
    case 'owner':
      return 'an owner'
    case 'admin':
      return 'an admin'
    case 'staff':
      return 'a staff member'
    default:
      return `a ${role}`
  }
}
