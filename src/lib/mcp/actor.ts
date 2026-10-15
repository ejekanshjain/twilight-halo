import 'server-only'

import { AsyncLocalStorage } from 'node:async_hooks'
import type { getAuthSession } from '~/lib/auth'

/**
 * The person an AI tool acts for, shaped like a signed-in session so server
 * actions accept it unchanged. Platform admin flags are always false: an AI
 * tool never gets admin-panel reach.
 */
export type McpActor = NonNullable<Awaited<ReturnType<typeof getAuthSession>>>

const actorStore = new AsyncLocalStorage<McpActor>()

/** Run `fn` with server actions treating `actor` as the signed-in user. */
export function runAsMcpActor<T>(actor: McpActor, fn: () => Promise<T>) {
  return actorStore.run(actor, fn)
}

/** The AI tool's user while an MCP tool call runs, otherwise undefined. */
export function getMcpActor() {
  return actorStore.getStore()
}
