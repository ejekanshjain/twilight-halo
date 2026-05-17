/**
 * @fileoverview Access-control definitions for the Better Auth admin plugin.
 *
 * The platform has three roles:
 *
 * - `superadmin` — full control of the admin panel. Can list, view, create,
 *   update, change the role of, ban and impersonate any user (including other
 *   admins and superadmins), and manage payment gateways.
 * - `admin` — may open the admin panel and work with customer-facing data
 *   (restaurants, support, billing overviews), but is intentionally granted no
 *   user-management, impersonation or payment-gateway permissions.
 * - `user` — a regular customer with no admin-panel access.
 *
 * These statements/roles are shared by both the server (`auth.ts`) and the
 * client (`auth-client.ts`) so permission checks stay consistent everywhere.
 *
 * @module lib/permissions
 */

import { createAccessControl } from 'better-auth/plugins/access'
import { defaultStatements } from 'better-auth/plugins/admin/access'

/**
 * The full set of permissions available across the admin panel.
 *
 * `defaultStatements` contributes the admin plugin's built-in `user` and
 * `session` resources; `paymentGateway` is a custom resource for this app.
 */
export const statement = {
  ...defaultStatements,
  paymentGateway: ['list', 'create', 'update', 'delete']
} as const

export const ac = createAccessControl(statement)

/** Regular customer — no admin-panel privileges. */
export const user = ac.newRole({})

/**
 * Operational admin — can open the admin panel, but is deliberately given no
 * `user`, `session` or `paymentGateway` permissions. Anything gated on those
 * resources (user management, impersonation, payment gateways) is denied.
 */
export const admin = ac.newRole({})

/**
 * Full-control admin — receives every built-in user/session permission
 * (including `impersonate-admins`) plus all payment-gateway permissions.
 *
 * Each resource is granted explicitly rather than spreading
 * `defaultStatements` (which is the statement *definition*, not a grant).
 * This way a newly added resource is denied by default until it is
 * deliberately listed here.
 */
export const superadmin = ac.newRole({
  user: [...defaultStatements.user],
  session: [...defaultStatements.session],
  paymentGateway: ['list', 'create', 'update', 'delete']
})

/** Role map passed to the admin plugin on both server and client. */
export const roles = { user, admin, superadmin }

/** Roles that are allowed to reach the admin panel at all. */
export const adminRoles = ['admin', 'superadmin'] as const
