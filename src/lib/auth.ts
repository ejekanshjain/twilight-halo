import { validateEmail } from '@ejekanshjain/simple-email-validator'
import { createId } from '@paralleldrive/cuid2'
import { APIError, betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { createAuthMiddleware } from 'better-auth/api'
import { admin, lastLoginMethod, magicLink } from 'better-auth/plugins'
import { headers } from 'next/headers'
import { cache } from 'react'
import { start } from 'workflow/api'
import { db } from '~/db'
import {
  accountsTable,
  sessionsTable,
  usersTable,
  verificationsTable
} from '~/db/schema'
import { env } from '~/env'
import { sendMagicLinkEmail, sendWelcomeEmail } from './email-service'
import { ac, adminRoles, roles } from './permissions'
import { grantTrial } from './saas-billing'
import { siteConfig } from './siteConfig'

/**
 * Better Auth configuration for authentication and authorization
 *
 * Features:
 * - Email/password authentication
 * - OAuth (GitHub, Google)
 * - Magic link email authentication
 * - Admin role management
 */
export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: usersTable,
      session: sessionsTable,
      account: accountsTable,
      verification: verificationsTable
    }
  }),
  account: {
    accountLinking: {
      enabled: true
    }
  },
  advanced: {
    database: {
      generateId: ({ model }) => `${model}_${createId()}`
    }
  },
  user: {
    additionalFields: {
      phone: {
        type: 'string',
        input: true
      }
    },
    deleteUser: {
      enabled: true
    }
  },
  socialProviders: {
    github: {
      prompt: 'select_account',
      clientId: env.BETTER_AUTH_GITHUB_ID,
      clientSecret: env.BETTER_AUTH_GITHUB_SECRET
    },
    google: {
      prompt: 'select_account',
      clientId: env.BETTER_AUTH_GOOGLE_ID,
      clientSecret: env.BETTER_AUTH_GOOGLE_SECRET
    }
  },
  databaseHooks: {
    user: {
      create: {
        after: async user => {
          try {
            await start(sendWelcomeEmail, [
              user.email,
              {
                userName: user.name,
                companyName: siteConfig.name
              }
            ])
          } catch (error) {
            console.error('Failed to send welcome email:', error)
          }
          try {
            await grantTrial(user.id)
          } catch (error) {
            console.error('Failed to grant trial subscription:', error)
          }
        }
      }
    }
  },
  plugins: [
    magicLink({
      sendMagicLink: async ({ email, url }) => {
        try {
          await start(sendMagicLinkEmail, [
            email,
            {
              magicLink: url,
              companyName: siteConfig.name
            }
          ])
        } catch (error) {
          console.error('Failed to send magic link email:', error)
        }
      }
    }),
    admin({
      ac,
      roles,
      adminRoles: [...adminRoles],
      defaultRole: 'user'
    }),
    lastLoginMethod()
  ],
  hooks: {
    before: createAuthMiddleware(async ctx => {
      if (ctx.path === '/sign-in/magic-link' && ctx.body?.email) {
        try {
          const validation = await validateEmail({
            email: ctx.body.email
          })

          if (validation.isValid === false) {
            throw new APIError('BAD_REQUEST', {
              message: 'Please use a valid email address.'
            })
          }
        } catch (err) {
          console.error('Email validation failed', err)
        }
      }
    })
  }
})

/**
 * Gets current user session with caching
 *
 * Features:
 * - Cached per request (React cache)
 * - Returns null if not authenticated
 * - Includes isAdmin / isSuperAdmin flags for role-based access
 * - Type-safe session data
 *
 * `isAdmin` is true for both `admin` and `superadmin` (admin-panel access).
 * `isSuperAdmin` is true only for `superadmin` (user & payment-gateway
 * management, role changes and impersonation).
 *
 * @returns Session with user and role flags, or null if not authenticated
 */
export const getAuthSession = cache(async () => {
  const authSession = await auth.api.getSession({
    headers: await headers()
  })

  if (!authSession || !authSession.user || !authSession.session) return null

  const role = authSession.user.role
  const isSuperAdmin = role === 'superadmin'
  const isAdmin = role === 'admin' || isSuperAdmin

  return { ...authSession, isAdmin, isSuperAdmin }
})
