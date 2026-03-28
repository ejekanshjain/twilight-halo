'use client'

/**
 * Client-side authentication instance using Better Auth
 * Configured with multiple plugins for enhanced functionality:
 * - inferAdditionalFields: Infers custom fields from the server auth config
 * - magicLinkClient: Enables magic link authentication
 * - adminClient: Provides admin functionality
 * - anonymousClient: Supports anonymous authentication
 * - lastLoginMethodClient: Tracks the last login method used
 */
import {
  adminClient,
  anonymousClient,
  inferAdditionalFields,
  lastLoginMethodClient,
  magicLinkClient
} from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
import type { auth } from './auth'

/**
 * Destructured auth client exports for convenient access to:
 * - signIn: Function to sign in users
 * - signOut: Function to sign out users
 * - useSession: Hook to access current session state
 * - getLastUsedLoginMethod: Function to retrieve the last login method
 * - admin: Admin-related functions
 */
export const { signIn, signOut, useSession, getLastUsedLoginMethod, admin } =
  createAuthClient({
    plugins: [
      inferAdditionalFields<typeof auth>(),
      magicLinkClient(),
      adminClient(),
      anonymousClient(),
      lastLoginMethodClient()
    ]
  })
