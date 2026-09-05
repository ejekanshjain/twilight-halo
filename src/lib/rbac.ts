/**
 * Centralized RBAC predicates for restaurant-scoped roles.
 *
 * The role hierarchy is:
 *   - owner: exactly one per restaurant (the user matching restaurants.ownerId).
 *           Can transfer ownership and delete the restaurant.
 *   - admin: restaurant manager. Same powers as owner *except* ownership
 *           transfer and restaurant deletion.
 *   - staff: operational only. Can view menu and tables, and work orders;
 *           cannot change menu setup, settings, billing, or members.
 */

export type RestaurantRole = 'owner' | 'admin' | 'staff'

/** Roles that can be assigned to a member (everything except owner - */
/** ownership is conferred only via creation or transfer). */
export const ASSIGNABLE_ROLES = ['admin', 'staff'] as const

/** True for the manager-tier roles: owner and admin. */
export function isManagerRole(role: string | null | undefined): boolean {
  return role === 'owner' || role === 'admin'
}

/** Owner + admin can manage members, billing, settings. */
export const canManageMembers = isManagerRole
export const canManageBilling = isManagerRole
export const canManageSettings = isManagerRole

/** Human-readable role descriptions shown when assigning a restaurant role. */
export const ROLE_DESCRIPTIONS: Record<'admin' | 'staff', string> = {
  admin: 'Admin: manage settings, billing, and members',
  staff: 'Staff: view menu and tables, and handle orders'
}

/** Shown to an owner before they transfer ownership to another member. */
export const OWNERSHIP_DEMOTION_NOTICE =
  'After the transfer, your role becomes admin: you keep every permission except ownership transfer and restaurant deletion.'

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
