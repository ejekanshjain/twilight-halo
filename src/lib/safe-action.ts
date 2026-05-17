import { createSafeActionClient } from 'next-safe-action'
import { getAuthSession } from './auth'
import { recordWideEvent } from './otel'

/**
 * Configured safe action client with authentication middleware
 * This client wraps server actions with:
 * - Automatic input/output validation using Zod
 * - Type-safe error handling
 * - Server-side authentication injection
 *
 * All server actions using this client automatically receive the current auth session
 * in the context, making it easy to access user information in protected actions
 *
 * @example
 * export const myAction = actionClient
 *   .inputSchema(z.object({ name: z.string() }))
 *   .action(async ({ parsedInput: { name }, ctx }) => {
 *     const userId = ctx.user?.id // Auth injected automatically
 *     return { success: true }
 *   })
 */
export const actionClient = createSafeActionClient().use(
  async ({ next, ctx }) => {
    // Retrieve current authentication session
    const authSession = await getAuthSession()

    // Record user information in telemetry for all actions, if available
    if (authSession) {
      recordWideEvent({
        'user.id': authSession.user.id,
        'user.admin': authSession.isAdmin,
        'user.superAdmin': authSession.isSuperAdmin,
        'session.id': authSession.session.id
      })
    }

    // Inject auth session into action context for all downstream actions
    return next({
      ctx: {
        ...ctx,
        ...authSession
      }
    })
  }
)

export const authActionClient = actionClient.use(async ({ ctx, next }) => {
  if (!ctx?.user || !ctx?.session) {
    throw new Error('Unauthorized')
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
      session: ctx.session
    }
  })
})

/**
 * Action client for the admin panel.
 *
 * Allows both `admin` and `superadmin` roles. Use for actions that any
 * admin-panel user may run (customer data, support, billing overviews).
 */
export const adminActionClient = authActionClient.use(async ({ ctx, next }) => {
  if (!ctx.isAdmin) {
    throw new Error('Forbidden')
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
      session: ctx.session
    }
  })
})

/**
 * Action client restricted to the `superadmin` role.
 *
 * Use for privileged operations — user management, role changes,
 * impersonation and payment-gateway management — that `admin` users must not
 * be able to perform.
 */
export const superAdminActionClient = adminActionClient.use(
  async ({ ctx, next }) => {
    if (!ctx.isSuperAdmin) {
      throw new Error('Forbidden')
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
        session: ctx.session
      }
    })
  }
)
