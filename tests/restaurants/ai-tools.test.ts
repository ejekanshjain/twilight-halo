import { createId } from '@paralleldrive/cuid2'
import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { disconnectAppAction } from '~/app/actions/connected-apps'
import { handleMcpRequest } from '~/app/api/mcp/server'
import { db } from '~/db'
import {
  oauthClientsTable,
  oauthConsentsTable,
  restaurantUsersTable,
  usersTable
} from '~/db/schema'
import { MCP_READ_SCOPE } from '~/lib/constants'
import { asUser, expectData, Fixtures } from '../helpers'

const fx = new Fixtures()
afterEach(async () => {
  setSystemTime()
  await fx.cleanup()
})

type User = { id: string }

/**
 * Approve a test AI tool for `user`, as the consent page would. Pass the
 * `clientId` of an earlier call to reconnect the same tool.
 */
async function connect(
  user: User,
  clientId = `https://ai-tool.example/${createId()}/client.json`
) {
  await db
    .insert(oauthClientsTable)
    .values({
      clientId,
      name: 'Test AI Tool',
      redirectUris: ['https://ai-tool.example/callback'],
      // Ties the client to the user so fixture cleanup cascades to it.
      userId: user.id
    })
    .onConflictDoNothing()
  const [consent] = await db
    .insert(oauthConsentsTable)
    .values({
      clientId,
      userId: user.id,
      scopes: [MCP_READ_SCOPE],
      createdAt: new Date(),
      updatedAt: new Date()
    })
    .returning()
  return { clientId, consentId: consent!.id }
}

/** Call one MCP tool with an already-verified access token for `user`. */
async function callTool(
  user: User,
  clientId: string,
  name: string,
  args: Record<string, unknown> = {},
  issuedAt = new Date()
) {
  const request = new Request('http://localhost:3000/api/mcp', {
    method: 'POST',
    headers: {
      accept: 'application/json, text/event-stream',
      'content-type': 'application/json',
      'mcp-protocol-version': '2025-06-18'
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'tools/call',
      params: { name, arguments: args }
    })
  })
  const response = await handleMcpRequest(request, {
    sub: user.id,
    client_id: clientId,
    scope: MCP_READ_SCOPE,
    iat: Math.floor(issuedAt.getTime() / 1000),
    exp: Math.floor(issuedAt.getTime() / 1000) + 3600
  })
  // Responses are JSON or a server-sent event stream with one JSON message.
  const raw = await response.text()
  const body = JSON.parse(
    raw.startsWith('{')
      ? raw
      : raw
          .split('\n')
          .filter(line => line.startsWith('data:'))
          .map(line => line.slice(5))
          .join('')
  )
  const result = body.result as
    { isError?: boolean; content: { text: string }[] } | undefined
  return {
    status: response.status,
    isError: result?.isError ?? false,
    text: result?.content[0]?.text ?? body.error?.message ?? ''
  }
}

const json = (call: { text: string }) => JSON.parse(call.text)

const MARCH_1 = { from: '2026-03-01', to: '2026-03-01' }

describe('AI tool access over MCP', () => {
  test('owners and admins read reports; staff and outsiders cannot', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const outsider = await fx.platformUser('superadmin')
    const args = { restaurantId: ws.restaurant.id, report: 'sales', ...MARCH_1 }

    for (const user of [ws.owner, ws.admin]) {
      const { clientId } = await connect(user)
      const call = await callTool(user, clientId, 'get_report', args)
      expect(call.isError).toBe(false)
      expect(json(call).totals.orders).toBe(0)

      const dashboard = await callTool(user, clientId, 'get_dashboard', {
        restaurantId: ws.restaurant.id,
        ...MARCH_1
      })
      expect(json(dashboard).financial).not.toBeNull()
    }

    // Staff can open live sessions in the dashboard, but AI tools are for
    // owners and admins only.
    for (const user of [ws.staff, outsider]) {
      const { clientId } = await connect(user)
      const call = await callTool(user, clientId, 'get_live_sessions', {
        restaurantId: ws.restaurant.id
      })
      expect(call.isError).toBe(true)
      expect(call.text).toContain('permission')
    }
  })

  test('the plan must include AI tool access, checked on every request', async () => {
    const ws = await fx.workspace({ plan: 'essentials' })
    const { clientId } = await connect(ws.owner)
    const args = { restaurantId: ws.restaurant.id }

    const blocked = await callTool(
      ws.owner,
      clientId,
      'get_live_sessions',
      args
    )
    expect(blocked.isError).toBe(true)
    expect(blocked.text).toContain('does not include AI tool access')

    await fx.updatePlan(ws.plan.id, { enableAiTools: true })
    const allowed = await callTool(
      ws.owner,
      clientId,
      'get_live_sessions',
      args
    )
    expect(allowed.isError).toBe(false)
  })

  test('list_restaurants skips staff memberships and ineligible plans', async () => {
    const pro = await fx.workspace({ plan: 'pro' })
    const essentials = await fx.workspace({ plan: 'essentials' })
    const managed = await fx.workspace({ plan: 'ultimate' })
    // The pro owner is staff at `managed` and owns `essentials`.
    await db
      .update(restaurantUsersTable)
      .set({ userId: pro.owner.id })
      .where(eq(restaurantUsersTable.userId, managed.staff.id))
    await db
      .update(restaurantUsersTable)
      .set({ userId: pro.owner.id })
      .where(eq(restaurantUsersTable.userId, essentials.owner.id))

    const { clientId } = await connect(pro.owner)
    const call = await callTool(pro.owner, clientId, 'list_restaurants')
    expect(json(call).map((r: { id: string }) => r.id)).toEqual([
      pro.restaurant.id
    ])
  })

  test('order details include guest contact details', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const { menuItem } = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem,
      customerName: 'Asha Rao',
      customerPhone: '+919800000000',
      customerEmail: 'asha@example.com'
    })
    const { clientId } = await connect(ws.owner)

    const call = await callTool(ws.owner, clientId, 'get_order', {
      restaurantId: ws.restaurant.id,
      orderId: order.id
    })
    expect(json(call)).toMatchObject({
      customerName: 'Asha Rao',
      customerPhone: '+919800000000',
      customerEmail: 'asha@example.com'
    })
  })

  test('table lists leave out the table link codes', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const { table } = await fx.ops(ws.restaurant)
    const { clientId } = await connect(ws.owner)

    const call = await callTool(ws.owner, clientId, 'list_tables', {
      restaurantId: ws.restaurant.id
    })
    expect(call.isError).toBe(false)
    expect(json(call)[0]).toEqual([
      expect.objectContaining({ id: table.id, name: table.name })
    ])
    expect(call.text).not.toContain(table.code)
  })

  test('the live sessions overview leaves out the table link codes', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const { table } = await fx.ops(ws.restaurant)
    const { clientId } = await connect(ws.owner)

    const call = await callTool(ws.owner, clientId, 'get_live_sessions', {
      restaurantId: ws.restaurant.id
    })
    expect(call.isError).toBe(false)
    expect(json(call)).toEqual([
      expect.objectContaining({ id: table.id, name: table.name })
    ])
    expect(call.text).not.toContain(table.code)
  })

  test('date ranges are whole days in the restaurant time zone', async () => {
    // The plan assignment starts at creation, so create before the orders.
    setSystemTime(new Date('2026-02-01T00:00:00Z'))
    const ws = await fx.workspace({ plan: 'pro' })
    const { menuItem } = await fx.ops(ws.restaurant)
    // 23:30 on 1 March and 00:30 on 2 March in Asia/Kolkata. Both instants
    // fall on 1 March in UTC, so a UTC range would count both on 1 March.
    for (const placedAt of ['2026-03-01T18:00:00Z', '2026-03-01T19:00:00Z']) {
      setSystemTime(new Date(placedAt))
      await fx.seedOrder(ws.restaurant, { menuItem })
    }
    setSystemTime(new Date('2026-03-10T00:00:00Z'))
    const { clientId } = await connect(ws.owner)

    const ordersOn = async (day: string) => {
      const call = await callTool(ws.owner, clientId, 'get_report', {
        restaurantId: ws.restaurant.id,
        report: 'sales',
        from: day,
        to: day
      })
      return json(call).totals.orders
    }
    expect(await ordersOn('2026-03-01')).toBe(1)
    expect(await ordersOn('2026-03-02')).toBe(1)
  })

  test('disconnecting stops the next request', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const { clientId, consentId } = await connect(ws.owner)
    const args = { restaurantId: ws.restaurant.id }
    expect(
      (await callTool(ws.owner, clientId, 'get_live_sessions', args)).status
    ).toBe(200)

    expectData(await asUser(ws.owner, () => disconnectAppAction({ consentId })))
    const call = await callTool(ws.owner, clientId, 'get_live_sessions', args)
    expect(call.status).toBe(401)
    expect(call.text).toContain('no longer connected')
  })

  test('reconnecting does not revive tokens from before the disconnect', async () => {
    setSystemTime(new Date('2026-03-01T10:00:00Z'))
    const ws = await fx.workspace({ plan: 'pro' })
    const { clientId, consentId } = await connect(ws.owner)
    const oldToken = new Date()
    const args = { restaurantId: ws.restaurant.id }

    setSystemTime(new Date('2026-03-01T10:10:00Z'))
    expectData(await asUser(ws.owner, () => disconnectAppAction({ consentId })))
    await connect(ws.owner, clientId)

    const stale = await callTool(
      ws.owner,
      clientId,
      'get_live_sessions',
      args,
      oldToken
    )
    expect(stale.status).toBe(401)
    const fresh = await callTool(ws.owner, clientId, 'get_live_sessions', args)
    expect(fresh.status).toBe(200)
  })

  test('another person cannot disconnect your AI tool', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const { clientId, consentId } = await connect(ws.owner)

    const result = await asUser(ws.admin, () =>
      disconnectAppAction({ consentId })
    )
    expect(result.serverError).toContain('already disconnected')
    expect(
      (
        await callTool(ws.owner, clientId, 'get_live_sessions', {
          restaurantId: ws.restaurant.id
        })
      ).status
    ).toBe(200)
  })

  test('a suspended account is refused', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const { clientId } = await connect(ws.owner)
    await db
      .update(usersTable)
      .set({ banned: true })
      .where(eq(usersTable.id, ws.owner.id))

    const call = await callTool(ws.owner, clientId, 'list_restaurants')
    expect(call.status).toBe(403)
  })
})
