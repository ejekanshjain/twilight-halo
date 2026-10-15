import { auth } from '~/lib/auth'

/**
 * Authorization server metadata (RFC 8414) at the root path AI tools try
 * first. The OAuth provider plugin builds the response.
 */
export const GET = (request: Request) => auth.handler(request)
