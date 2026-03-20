import { toNextJsHandler } from 'better-auth/next-js'
import { auth } from '~/lib/auth'

/**
 * API Handler Exports
 *
 * Converts Better Auth instance to Next.js route handlers.
 * Exports both GET and POST to handle all HTTP methods.
 *
 * @export
 * @type {{GET: Function; POST: Function}}
 */
export const { GET, POST } = toNextJsHandler(auth.handler)
