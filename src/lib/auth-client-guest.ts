'use client'

/**
 * Guest-specific authentication client using Better Auth
 *
 * This client is configured to interact with the /api/guest-auth endpoint,
 * ensuring storefront guest sessions are isolated from admin sessions.
 */
import { anonymousClient, inferAdditionalFields } from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
import type { authGuest } from './auth-guest'

const guestAuthClient = createAuthClient({
  baseURL: process.env.NEXT_PUBLIC_APP_URL,
  basePath: '/api/guest-auth',
  plugins: [
    inferAdditionalFields<typeof authGuest>(),
    anonymousClient()
  ]
})

export const { 
  signIn: authSignInGuest, 
  signOut: authSignOutGuest, 
  useSession: useAuthSessionGuest 
} = guestAuthClient
