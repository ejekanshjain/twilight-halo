import 'server-only'

import { cimd } from '@better-auth/cimd'
import { fetchClientMetadataResource } from '@better-auth/cimd/node'
import { mcp } from '@better-auth/mcp'
import { validateEmail } from '@ejekanshjain/simple-email-validator'
import { createId } from '@paralleldrive/cuid2'
import { APIError, betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { createAuthMiddleware, getSessionFromCtx } from 'better-auth/api'
import { admin, jwt, lastLoginMethod, magicLink } from 'better-auth/plugins'
import { headers } from 'next/headers'
import { cache } from 'react'
import { start } from 'workflow/api'
import { db } from '~/db'
import {
  accountsTable,
  jwksTable,
  oauthAccessTokensTable,
  oauthClientAssertionsTable,
  oauthClientResourcesTable,
  oauthClientsTable,
  oauthConsentsTable,
  oauthRefreshTokensTable,
  oauthResourcesTable,
  sessionsTable,
  usersTable,
  verificationsTable
} from '~/db/schema'
import { env } from '~/env'
import { ac, adminRoles, roles } from './auth-permissions'
import { MCP_CONSENT_PATH, MCP_READ_SCOPE } from './constants'
import { sendMagicLinkEmail, sendWelcomeEmail } from './email-service'
import { mcpServerUrl } from './mcp/url'
import { siteConfig } from './siteConfig'

// Steps of an AI tool's connection flow that can issue it a sign-in code.
const OAUTH_FLOW_PATHS = new Set([
  '/oauth2/authorize',
  '/oauth2/consent',
  '/oauth2/continue'
])

/**
 * Better Auth configuration for authentication and authorization
 *
 * Features:
 * - OAuth (GitHub, Google)
 * - Magic link email authentication
 * - Admin role management
 * - OAuth sign-in for AI tools that read restaurant data over MCP
 */
export const auth = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: usersTable,
      session: sessionsTable,
      account: accountsTable,
      verification: verificationsTable,
      jwks: jwksTable,
      oauthClient: oauthClientsTable,
      oauthResource: oauthResourcesTable,
      oauthClientResource: oauthClientResourcesTable,
      oauthRefreshToken: oauthRefreshTokensTable,
      oauthAccessToken: oauthAccessTokensTable,
      oauthConsent: oauthConsentsTable,
      oauthClientAssertion: oauthClientAssertionsTable
    }
  }),
  // The JWT plugin's session-token endpoint is unused; AI tools get tokens
  // through the OAuth flow only.
  disabledPaths: ['/token'],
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
        required: false,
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
    lastLoginMethod(),
    jwt({ disableSettingJwtHeader: true }),
    mcp({
      resource: mcpServerUrl,
      loginPage: '/login',
      consentPage: MCP_CONSENT_PATH,
      scopes: [MCP_READ_SCOPE, 'offline_access'],
      grantTypes: ['authorization_code', 'refresh_token'],
      // AI tools identify themselves with a public metadata document (CIMD).
      // Nobody registers apps or edits resources by hand, so deny both.
      clientPrivileges: () => false,
      resourcePrivileges: () => false
    }),
    cimd({ fetchClientMetadataResource, metadataProfile: 'mcp-2026-07-28' })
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

      // A connection made while impersonating would outlive the impersonation
      // and keep reading the customer's restaurants. Authorize skips the
      // approval page when the customer already approved the same tool, so
      // every step of the flow has to refuse, not only the approval.
      if (OAUTH_FLOW_PATHS.has(ctx.path)) {
        const session = await getSessionFromCtx(ctx)
        if (session?.session.impersonatedBy) {
          throw new APIError('FORBIDDEN', {
            message:
              'Stop impersonating before you connect an AI tool. A connection made now keeps access after you stop.'
          })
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
 * `isSuperAdmin` is true only for `superadmin` (user management, role changes,
 * and impersonation).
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
