import { toNextJsHandler } from 'better-auth/next-js'
import { authGuest } from '~/lib/auth-guest'

/**
 * Route handler for guest-specific authentication
 *
 * This handler processes all requests to /api/guest-auth/*
 */
export const { GET, POST } = toNextJsHandler(authGuest)
