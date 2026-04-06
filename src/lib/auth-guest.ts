import { createId } from '@paralleldrive/cuid2'
import { betterAuth } from 'better-auth'
import { drizzleAdapter } from 'better-auth/adapters/drizzle'
import { anonymous } from 'better-auth/plugins'
import { headers } from 'next/headers'
import { cache } from 'react'
import { db } from '~/db'
import {
  accountsTable,
  sessionsTable,
  usersTable,
  verificationsTable
} from '~/db/schema'

/**
 * Guest-specific Better Auth instance
 *
 * Designed to separate anonymous guest sessions on the storefront
 * from the main staff/admin authentication.
 *
 * Config:
 * - basePath: /api/guest-auth
 * - cookie: better-auth-guest.session
 * - plugins: only anonymous()
 */
export const authGuest = betterAuth({
  database: drizzleAdapter(db, {
    provider: 'pg',
    schema: {
      user: usersTable,
      session: sessionsTable,
      account: accountsTable,
      verification: verificationsTable
    }
  }),
  basePath: '/api/guest-auth',
  advanced: {
    cookiePrefix: 'better-auth-guest',
    database: {
      generateId: ({ model }) => `${model}_${createId()}`
    }
  },
  user: {
    additionalFields: {
      phone: {
        type: 'string',
        input: true
      },
      isAnonymous: {
        type: 'boolean',
        input: true
      }
    }
  },
  plugins: [
    anonymous()
  ]
})

/**
 * Gets the current guest session with caching
 *
 * @returns Guest session or null if not authenticated as guest
 */
export const getGuestSession = cache(async () => {
  const guestSession = await authGuest.api.getSession({
    headers: await headers()
  })

  if (!guestSession || !guestSession.user || !guestSession.session) return null

  return guestSession
})
