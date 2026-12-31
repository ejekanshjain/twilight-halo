import 'server-only'

import {
  createMcpHandler,
  McpServer,
  type AuthInfo,
  type CallToolResult
} from '@modelcontextprotocol/server'
import { and, eq } from 'drizzle-orm'
import { z } from 'zod'
import { getMenuItemAddOnGroupsAction } from '~/app/(app)/actions/add-ons'
import { getCategoriesAction } from '~/app/(app)/actions/categories'
import { getChargesAction } from '~/app/(app)/actions/charges'
import { getRestaurantDashboard } from '~/app/(app)/actions/dashboard'
import {
  getInvoiceByIdAction,
  getInvoicesAction
} from '~/app/(app)/actions/invoices'
import { getLiveSessionsOverviewAction } from '~/app/(app)/actions/live-sessions'
import {
  getInvitationsAction,
  getMembersAction
} from '~/app/(app)/actions/members'
import { getMenuItemsAction } from '~/app/(app)/actions/menu'
import { getOrderByIdAction, getOrdersAction } from '~/app/(app)/actions/orders'
import {
  getItemsReport,
  getPaymentsReport,
  getSalesReport,
  getTablesReport,
  getTaxesReport
} from '~/app/(app)/actions/reports'
import { getReviews } from '~/app/(app)/actions/reviews'
import { getTablesAction } from '~/app/(app)/actions/tables'
import { getTaxClassesAction } from '~/app/(app)/actions/tax-classes'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import {
  invoiceRefundStatusEnum,
  invoiceSettlementStatusEnum,
  invoiceStatusEnum,
  menuItemStatusEnum,
  menuItemTypeEnum,
  restaurantInvitationStatusEnum,
  restaurantUserRoleEnum,
  salesOrderSourceEnum,
  salesOrderStatusEnum
} from '~/db/enums'
import { oauthConsentsTable, usersTable } from '~/db/schema'
import { MAX_DASHBOARD_RANGE_DAYS, MAX_FILTER_VALUES } from '~/lib/constants'
import { resolveDashboardRange } from '~/lib/dashboard-range'
import { isAppError } from '~/lib/errors'
import { assertAiToolAccess, listAiToolRestaurants } from '~/lib/mcp/access'
import { runAsMcpActor, type McpActor } from '~/lib/mcp/actor'
import { mcpServerUrl } from '~/lib/mcp/url'
import { recordError, recordWideEvent } from '~/lib/otel'
import { siteConfig } from '~/lib/siteConfig'
import { isDateKey } from '~/lib/timezone'

/** Verified access-token claims the MCP endpoint reads. */
type AccessTokenClaims = {
  sub?: unknown
  client_id?: unknown
  scope?: unknown
  iat?: number
  exp?: number
}

/** What a server action resolves to; only these fields reach the AI tool. */
type ActionResult = {
  data?: unknown
  serverError?: string
  validationErrors?: unknown
}

// Every tool only reads, so AI tools can call them without asking first.
const READ_ONLY = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: false
}

const restaurantId = z
  .string()
  .min(1)
  .max(255)
  .describe('Restaurant ID from list_restaurants')

const dateKey = (bound: 'first' | 'last') =>
  z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine(isDateKey, 'Use a real calendar day as YYYY-MM-DD')
    .describe(
      `${bound === 'first' ? 'First' : 'Last'} day to include, as YYYY-MM-DD in the restaurant's time zone`
    )

const dateRange = {
  from: dateKey('first'),
  to: dateKey('last')
}

const page = z
  .number()
  .int()
  .positive()
  .optional()
  .describe('Page number, starting at 1')
const limit = z
  .number()
  .int()
  .min(10)
  .max(100)
  .optional()
  .describe('Rows per page, from 10 to 100. Defaults to 10.')
const search = z.string().max(255).optional()
const sortOrder = z.enum(SortOrderEnum).optional()
const oneOf = <T extends string>(values: readonly [T, ...T[]]) =>
  z.array(z.enum(values)).max(MAX_FILTER_VALUES).optional()

const REPORTS = {
  sales: getSalesReport,
  items: getItemsReport,
  taxes: getTaxesReport,
  payments: getPaymentsReport,
  tables: getTablesReport
}

const RESPONSE_NOTES =
  'Money amounts are decimal strings in the restaurant currency. Timestamps are ISO 8601 in UTC.'

function textResult(text: string, isError = false): CallToolResult {
  return { content: [{ type: 'text', text }], isError }
}

/** Flatten next-safe-action's nested `_errors` tree into readable lines. */
function validationMessages(errors: unknown, path = ''): string[] {
  if (!errors || typeof errors !== 'object') return []
  return Object.entries(errors).flatMap(([key, value]) =>
    key === '_errors' && Array.isArray(value)
      ? value.map(message => (path ? `${path}: ${message}` : String(message)))
      : validationMessages(value, path ? `${path}.${key}` : key)
  )
}

function actionResult(result: ActionResult): CallToolResult {
  if (result.serverError) return textResult(result.serverError, true)
  const messages = validationMessages(result.validationErrors)
  if (messages.length) return textResult(messages.join('\n'), true)
  return textResult(JSON.stringify(result.data ?? null))
}

/**
 * Build the MCP server for one request. Each tool checks that the actor
 * manages the restaurant and that its plan includes AI tool access, then runs
 * the dashboard's own server action as the actor.
 */
function buildServer(actor: McpActor) {
  const server = new McpServer({
    name: siteConfig.name,
    version: '1.0.0'
  })

  const call = async (
    tool: string,
    run: () => Promise<CallToolResult>
  ): Promise<CallToolResult> => {
    recordWideEvent({ 'mcp.tool': tool, 'user.id': actor.user.id })
    try {
      return await runAsMcpActor(actor, run)
    } catch (error) {
      if (isAppError(error)) return textResult(error.message, true)
      recordError(error)
      return textResult(
        `${tool} failed to load. Try again, and contact support if it keeps failing.`,
        true
      )
    }
  }

  /** Register a read-only tool scoped to one restaurant. */
  const restaurantTool = <S extends z.ZodType<{ restaurantId: string }>>(
    name: string,
    config: { title: string; description: string; input: S },
    run: (input: z.output<S>, timeZone: string) => Promise<ActionResult>
  ) => {
    server.registerTool(
      name,
      {
        title: config.title,
        description: `${config.description} ${RESPONSE_NOTES}`,
        inputSchema: config.input as z.ZodType<{ restaurantId: string }>,
        annotations: READ_ONLY
      },
      // The SDK has already parsed `input` against `config.input`.
      async input =>
        call(name, async () => {
          const args = input as z.output<S>
          const { timeZone } = await assertAiToolAccess(
            args.restaurantId,
            actor.user.id
          )
          return actionResult(await run(args, timeZone))
        })
    )
  }

  /** Resolve inclusive restaurant-local days to the half-open dashboard range. */
  const range = (input: { from: string; to: string }, timeZone: string) => {
    const { from, to } = resolveDashboardRange({
      preset: 'custom',
      fromKey: input.from,
      toKey: input.to,
      timeZone
    })
    return { from, to }
  }

  server.registerTool(
    'list_restaurants',
    {
      title: 'List Restaurants',
      description:
        'List the restaurants you can read: those where you are an owner or admin and the plan includes AI tool access. Call this first to get restaurant IDs, currencies, and time zones.',
      annotations: READ_ONLY
    },
    async () =>
      call('list_restaurants', async () =>
        textResult(JSON.stringify(await listAiToolRestaurants(actor.user.id)))
      )
  )

  restaurantTool(
    'get_dashboard',
    {
      title: 'Get Dashboard',
      description: `Dashboard summary for a date range of up to ${MAX_DASHBOARD_RANGE_DAYS} days: orders, revenue, payments, busiest hours, top items, categories, tables, ratings, and orders that need attention.`,
      input: z.object({ restaurantId, ...dateRange })
    },
    (input, timeZone) =>
      getRestaurantDashboard({
        restaurantId: input.restaurantId,
        ...range(input, timeZone)
      })
  )

  restaurantTool(
    'get_report',
    {
      title: 'Get Report',
      description: `One restaurant report for a date range of up to ${MAX_DASHBOARD_RANGE_DAYS} days, with totals, a comparison to the previous period, and a time series. sales: completed orders, discounts, charges, tax, and net sales by source. items: quantity and net sales per menu item and category. taxes: taxable sales and tax per rate from issued invoices. payments: collected, refunded, and outstanding amounts per payment method. tables: sessions, orders, and net sales per table.`,
      input: z.object({
        restaurantId,
        report: z.enum(['sales', 'items', 'taxes', 'payments', 'tables']),
        ...dateRange
      })
    },
    (input, timeZone) =>
      REPORTS[input.report]({
        restaurantId: input.restaurantId,
        ...range(input, timeZone)
      })
  )

  restaurantTool(
    'list_orders',
    {
      title: 'List Orders',
      description:
        'Search orders, newest first by default. Search matches order number and guest name, phone, or email. Each order includes its table, items, charges, and the ID of the active invoice that bills it.',
      input: z.object({
        restaurantId,
        page,
        limit,
        search,
        status: oneOf(salesOrderStatusEnum.enumValues),
        source: oneOf(salesOrderSourceEnum.enumValues),
        sessionId: z.string().max(255).optional(),
        sortBy: z.enum(['orderNumber', 'createdAt', 'total']).optional(),
        sortOrder
      })
    },
    ({ status, source, ...input }) =>
      getOrdersAction({ ...input, filters: { status, source } })
  )

  restaurantTool(
    'get_order',
    {
      title: 'Get Order',
      description:
        'One order with its items, charges, review, guest details, the invoice that bills it, and when its table session ended.',
      input: z.object({ restaurantId, orderId: z.string().min(1).max(255) })
    },
    getOrderByIdAction
  )

  restaurantTool(
    'list_invoices',
    {
      title: 'List Invoices',
      description:
        'Search invoices, newest first by default. Search matches invoice number and guest details.',
      input: z.object({
        restaurantId,
        page,
        limit,
        search,
        status: oneOf(invoiceStatusEnum.enumValues),
        settlementStatus: oneOf(invoiceSettlementStatusEnum.enumValues),
        refundStatus: oneOf(invoiceRefundStatusEnum.enumValues),
        sortBy: z
          .enum(['invoiceNumber', 'issuedAt', 'total', 'amountPaid'])
          .optional(),
        sortOrder
      })
    },
    ({ status, settlementStatus, refundStatus, ...input }) =>
      getInvoicesAction({
        ...input,
        filters: { status, settlementStatus, refundStatus }
      })
  )

  restaurantTool(
    'get_invoice',
    {
      title: 'Get Invoice',
      description:
        'One invoice with its items, charges, tax summary, billed orders, payments, refunds, and balance due.',
      input: z.object({ restaurantId, invoiceId: z.string().min(1).max(255) })
    },
    getInvoiceByIdAction
  )

  restaurantTool(
    'list_menu_items',
    {
      title: 'List Menu Items',
      description:
        'Search menu items with their prices, categories, and availability.',
      input: z.object({
        restaurantId,
        page,
        limit,
        search,
        categoryId: z
          .array(z.string().max(255))
          .max(MAX_FILTER_VALUES)
          .optional(),
        type: oneOf(menuItemTypeEnum.enumValues),
        status: oneOf(menuItemStatusEnum.enumValues),
        isAvailable: z.boolean().optional(),
        sortBy: z.enum(['name', 'price', 'sortOrder', 'createdAt']).optional(),
        sortOrder
      })
    },
    ({ categoryId, type, status, isAvailable, ...input }) =>
      getMenuItemsAction({
        ...input,
        filters: {
          categoryId,
          type,
          status,
          isAvailable: isAvailable === undefined ? undefined : [isAvailable]
        }
      })
  )

  restaurantTool(
    'list_categories',
    {
      title: 'List Categories',
      description: 'Search menu categories.',
      input: z.object({
        restaurantId,
        page,
        limit,
        search,
        sortBy: z.enum(['name', 'sortOrder', 'createdAt']).optional(),
        sortOrder
      })
    },
    getCategoriesAction
  )

  restaurantTool(
    'get_menu_item_add_ons',
    {
      title: 'Get Menu Item Add-Ons',
      description:
        'The add-on groups and options a guest can choose for one menu item.',
      input: z.object({ restaurantId, menuItemId: z.string().min(1).max(255) })
    },
    getMenuItemAddOnGroupsAction
  )

  restaurantTool(
    'list_charges',
    {
      title: 'List Charges',
      description:
        'Search the extra charges the restaurant adds to orders, such as service charges.',
      input: z.object({
        restaurantId,
        page,
        limit,
        search,
        sortBy: z
          .enum(['name', 'type', 'isActive', 'sortOrder', 'createdAt'])
          .optional(),
        sortOrder
      })
    },
    getChargesAction
  )

  restaurantTool(
    'list_tax_classes',
    {
      title: 'List Tax Classes',
      description: 'Search tax classes with their rates.',
      input: z.object({
        restaurantId,
        page,
        limit,
        search,
        sortBy: z
          .enum(['name', 'isDefault', 'includedInPrice', 'createdAt'])
          .optional(),
        sortOrder
      })
    },
    getTaxClassesAction
  )

  restaurantTool(
    'list_tables',
    {
      title: 'List Tables',
      description: 'Search tables by name, with their capacity and status.',
      input: z.object({
        restaurantId,
        page,
        limit,
        search,
        isActive: z.boolean().optional(),
        sortBy: z.enum(['name', 'capacity', 'createdAt']).optional(),
        sortOrder
      })
    },
    async ({ isActive, ...input }) => {
      const result = await getTablesAction({
        ...input,
        filters: { isActive: isActive === undefined ? undefined : [isActive] }
      })
      if (!result.data) return result

      const [tables, total] = result.data
      return {
        ...result,
        data: [
          tables.map(table => ({
            id: table.id,
            name: table.name,
            capacity: table.capacity,
            isActive: table.isActive,
            createdAt: table.createdAt
          })),
          total
        ]
      }
    }
  )

  restaurantTool(
    'get_live_sessions',
    {
      title: 'Get Live Sessions',
      description:
        'Every table with its open guest session, if any, and the number of active orders.',
      input: z.object({ restaurantId })
    },
    getLiveSessionsOverviewAction
  )

  restaurantTool(
    'list_reviews',
    {
      title: 'List Reviews',
      description:
        'Search guest reviews with their rating, comment, and order.',
      input: z.object({
        restaurantId,
        page,
        limit,
        search,
        rating: z.array(z.number().int().min(1).max(5)).max(5).optional(),
        sortBy: z.enum(['createdAt', 'rating']).optional(),
        sortOrder
      })
    },
    ({ rating, ...input }) =>
      getReviews({ ...input, filters: { rating: rating?.map(String) } })
  )

  restaurantTool(
    'list_members',
    {
      title: 'List Team Members',
      description: "Search the restaurant team with each member's role.",
      input: z.object({
        restaurantId,
        page,
        limit,
        search,
        role: oneOf(restaurantUserRoleEnum.enumValues),
        sortBy: z.enum(['name', 'email', 'role', 'createdAt']).optional(),
        sortOrder
      })
    },
    ({ role, ...input }) => getMembersAction({ ...input, filters: { role } })
  )

  restaurantTool(
    'list_invitations',
    {
      title: 'List Invitations',
      description: 'Search invitations to join the restaurant team.',
      input: z.object({
        restaurantId,
        page,
        limit,
        search,
        status: oneOf(restaurantInvitationStatusEnum.enumValues),
        sortBy: z.enum(['email', 'role', 'createdAt']).optional(),
        sortOrder
      })
    },
    ({ status, ...input }) =>
      getInvitationsAction({ ...input, filters: { status } })
  )

  return server
}

const mcpHandler = createMcpHandler(
  ({ authInfo }) => {
    const actor = authInfo?.extra?.actor as McpActor | undefined
    if (!actor)
      throw new Error('MCP request reached the server without an actor')
    return buildServer(actor)
  },
  { onerror: recordError }
)

function jsonRpcError(status: number, message: string, headers?: HeadersInit) {
  return Response.json(
    { jsonrpc: '2.0', error: { code: -32000, message }, id: null },
    { status, headers }
  )
}

const resourceMetadataUrl = (() => {
  const url = new URL(mcpServerUrl)
  return `${url.origin}/.well-known/oauth-protected-resource${url.pathname}`
})()

function isBanned(user: typeof usersTable.$inferSelect) {
  return !!user.banned && (!user.banExpires || user.banExpires > new Date())
}

/**
 * Serve one MCP request whose access token is already verified.
 *
 * The token stays valid until it expires, so this re-checks on every request
 * that the approval still exists, predates the token, and the account is in
 * good standing. That is what makes **Disconnect** take effect on the AI
 * tool's next request.
 */
export async function handleMcpRequest(
  request: Request,
  claims: AccessTokenClaims
): Promise<Response> {
  const userId = typeof claims.sub === 'string' ? claims.sub : undefined
  const clientId =
    typeof claims.client_id === 'string' ? claims.client_id : undefined

  const [consent, user] =
    userId && clientId
      ? await Promise.all([
          db.query.oauthConsentsTable.findFirst({
            where: and(
              eq(oauthConsentsTable.userId, userId),
              eq(oauthConsentsTable.clientId, clientId)
            ),
            columns: { id: true, createdAt: true, updatedAt: true }
          }),
          db.query.usersTable.findFirst({ where: eq(usersTable.id, userId) })
        ])
      : []

  // A token issued before the current approval belongs to a connection you
  // disconnected, so reconnecting the same tool must not revive it.
  const issuedBeforeApproval =
    !consent ||
    claims.iat === undefined ||
    claims.iat < Math.floor(consent.createdAt.getTime() / 1000)

  if (!clientId || !user || issuedBeforeApproval) {
    return jsonRpcError(
      401,
      'This AI tool is no longer connected. Connect it again to read restaurant data.',
      // Points the AI tool back at sign-in so you can reconnect it.
      {
        'WWW-Authenticate': `Bearer error="invalid_token", resource_metadata="${resourceMetadataUrl}"`
      }
    )
  }
  if (isBanned(user)) {
    return jsonRpcError(
      403,
      'This account is suspended, so AI tools cannot read its restaurants. Contact support to restore access.'
    )
  }

  recordWideEvent({ 'mcp.client_id': clientId, 'mcp.consent_id': consent.id })

  const actor: McpActor = {
    user,
    session: {
      // The approval stands in for a session: it identifies this connection.
      id: consent.id,
      userId: user.id,
      token: '',
      expiresAt: new Date((claims.exp ?? 0) * 1000),
      createdAt: consent.createdAt,
      updatedAt: consent.updatedAt,
      ipAddress: null,
      userAgent: null,
      impersonatedBy: null
    },
    isAdmin: false,
    isSuperAdmin: false
  }
  const authInfo: AuthInfo = {
    token: request.headers.get('authorization')?.replace(/^\S+\s+/, '') ?? '',
    clientId,
    scopes: typeof claims.scope === 'string' ? claims.scope.split(' ') : [],
    expiresAt: claims.exp,
    extra: { actor }
  }
  return mcpHandler.fetch(request, { authInfo })
}
