'use client'

/**
 * Client-side authentication instance using Better Auth
 * Plugins:
 * - inferAdditionalFields: Infers custom fields from the server auth config
 * - magicLinkClient: Enables magic link authentication
 * - adminClient: user management and impersonation calls
 * - lastLoginMethodClient: Tracks the last login method used
 * - oauthProviderClient: approves or denies an AI tool's connection request
 */
import { oauthProviderClient } from '@better-auth/oauth-provider/client'
import {
  adminClient,
  inferAdditionalFields,
  lastLoginMethodClient,
  magicLinkClient
} from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
import type { auth } from './auth'
import { ac, roles } from './auth-permissions'

/**
 * Re-exported auth client methods.
 * - signIn: sign in users
 * - signOut: sign out users
 * - getLastUsedLoginMethod: retrieve the last login method
 * - admin: admin-related functions
 * - oauth2: answer an AI tool's connection request on the approval page
 */
export const {
  signIn,
  signOut,
  getLastUsedLoginMethod,
  admin,
  useSession,
  updateUser,
  oauth2
} = createAuthClient({
  plugins: [
    inferAdditionalFields<typeof auth>(),
    magicLinkClient(),
    adminClient({ ac, roles }),
    lastLoginMethodClient(),
    oauthProviderClient()
  ]
})
