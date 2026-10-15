import { requireMcpAuth } from '@better-auth/mcp'
import { auth } from '~/lib/auth'
import { MCP_READ_SCOPE } from '~/lib/constants'
import { mcpServerUrl } from '~/lib/mcp/url'
import { handleMcpRequest } from './server'

/**
 * MCP endpoint for AI tools such as ChatGPT and Claude. A request without a
 * valid access token gets a 401 that points the tool at sign-in.
 */
const handler = requireMcpAuth(auth, handleMcpRequest, {
  resource: mcpServerUrl,
  requiredScopes: [MCP_READ_SCOPE]
})

export { handler as DELETE, handler as GET, handler as POST }
