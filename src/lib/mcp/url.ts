import 'server-only'

import { env } from '~/env'
import { MCP_PATH } from '~/lib/constants'

/**
 * The address you paste into an AI tool. Access tokens carry it as their
 * audience, so the MCP endpoint rejects tokens issued for anything else.
 */
export const mcpServerUrl = new URL(MCP_PATH, env.BETTER_AUTH_URL).toString()
