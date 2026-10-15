import { auth } from '~/lib/auth'

/**
 * Protected resource metadata (RFC 9728) for the MCP endpoint. AI tools read
 * it to find where to sign in. The MCP plugin builds the response.
 */
export const GET = (request: Request) => auth.handler(request)
