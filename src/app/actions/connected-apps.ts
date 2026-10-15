'use server'

import { and, desc, eq } from 'drizzle-orm'
import { db } from '~/db'
import {
  oauthAccessTokensTable,
  oauthClientsTable,
  oauthConsentsTable,
  oauthRefreshTokensTable
} from '~/db/schema'
import { AppError, AppErrorCode } from '~/lib/errors'
import { listAiToolRestaurants } from '~/lib/mcp/access'
import { mcpServerUrl } from '~/lib/mcp/url'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import {
  aiToolConsentSchema,
  disconnectAppSchema
} from './connected-apps.validation'

/**
 * The web address an AI tool identifies itself with, such as `claude.ai`.
 * A tool picks its own display name, so the approval page shows this too.
 */
function clientHost(clientId: string) {
  try {
    return new URL(clientId).host
  } catch {
    return null
  }
}

function clientName(client: { name: string | null; clientId: string }) {
  return client.name || clientHost(client.clientId) || 'An AI tool'
}

/**
 * What the approval page shows: the AI tool asking for access and the
 * restaurants it would be able to read.
 */
export const getAiToolConsentAction = authActionClient
  .inputSchema(aiToolConsentSchema)
  .action(
    withWideEvent(
      'getAiToolConsentAction',
      async ({ parsedInput: { clientId }, ctx: { user, session } }) => {
        const client = await db.query.oauthClientsTable.findFirst({
          where: eq(oauthClientsTable.clientId, clientId),
          columns: { clientId: true, name: true, disabled: true }
        })
        if (!client || client.disabled) {
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'This AI tool is not recognized. Start connecting again from the AI tool.'
          )
        }

        const restaurants = await listAiToolRestaurants(user.id)
        return {
          name: clientName(client),
          host: clientHost(client.clientId),
          restaurants: restaurants.map(({ id, name, role, plan }) => ({
            id,
            name,
            role,
            plan
          })),
          isImpersonating: !!session.impersonatedBy
        }
      }
    )
  )

/** The connector address and the AI tools you approved, newest first. */
export const getConnectedAppsAction = authActionClient.action(
  withWideEvent('getConnectedAppsAction', async ({ ctx: { user } }) => {
    const rows = await db
      .select({
        id: oauthConsentsTable.id,
        clientId: oauthClientsTable.clientId,
        name: oauthClientsTable.name,
        connectedAt: oauthConsentsTable.createdAt
      })
      .from(oauthConsentsTable)
      .innerJoin(
        oauthClientsTable,
        eq(oauthConsentsTable.clientId, oauthClientsTable.clientId)
      )
      .where(eq(oauthConsentsTable.userId, user.id))
      .orderBy(desc(oauthConsentsTable.createdAt))

    return {
      serverUrl: mcpServerUrl,
      apps: rows.map(row => ({
        id: row.id,
        name: clientName(row),
        host: clientHost(row.clientId),
        connectedAt: row.connectedAt
      }))
    }
  })
)

/**
 * Disconnect an AI tool. Deleting the approval stops its next MCP request,
 * and deleting its tokens stops it from signing back in silently.
 */
export const disconnectAppAction = authActionClient
  .inputSchema(disconnectAppSchema)
  .action(
    withWideEvent(
      'disconnectAppAction',
      async ({ parsedInput: { consentId }, ctx: { user } }) => {
        const consent = await db.query.oauthConsentsTable.findFirst({
          where: and(
            eq(oauthConsentsTable.id, consentId),
            eq(oauthConsentsTable.userId, user.id)
          ),
          columns: { clientId: true }
        })
        if (!consent) {
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'This AI tool is already disconnected.'
          )
        }

        const { clientId } = consent
        await db.transaction(async tx => {
          await tx
            .delete(oauthConsentsTable)
            .where(
              and(
                eq(oauthConsentsTable.userId, user.id),
                eq(oauthConsentsTable.clientId, clientId)
              )
            )
          await tx
            .delete(oauthAccessTokensTable)
            .where(
              and(
                eq(oauthAccessTokensTable.userId, user.id),
                eq(oauthAccessTokensTable.clientId, clientId)
              )
            )
          await tx
            .delete(oauthRefreshTokensTable)
            .where(
              and(
                eq(oauthRefreshTokensTable.userId, user.id),
                eq(oauthRefreshTokensTable.clientId, clientId)
              )
            )
        })
        return { success: true }
      }
    )
  )
