import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { getAdminDashboard } from '~/app/(admin)/actions/dashboard'
import { db } from '~/db'
import { subscriptionsTable } from '~/db/schema'
import { MAX_DASHBOARD_RANGE_MS } from '~/lib/dashboard-metrics'
import {
  asUser,
  expectData,
  expectServerError,
  expectValidationError,
  Fixtures
} from '../helpers'

describe('admin dashboard', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('admin can load dashboard metrics for a date range', async () => {
    const admin = await fx.platformUser('admin')
    // Seed some activity
    await fx.workspace({ plan: 'pro' })

    const from = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    const to = new Date(Date.now() + 24 * 60 * 60 * 1000)

    const dash = await asUser(admin, () => getAdminDashboard({ from, to }))
    expectData(dash)
    expect(typeof dash.data.kpis.totalUsers).toBe('number')
    expect(typeof dash.data.kpis.totalRestaurants).toBe('number')
    expect(dash.data.kpis.totalUsers).toBeGreaterThanOrEqual(1)
    expect(dash.data.kpis.totalRestaurants).toBeGreaterThanOrEqual(1)
    expect(Array.isArray(dash.data.charts.signups)).toBe(true)
    expect(Array.isArray(dash.data.lists.recentSignups)).toBe(true)
  })

  test('future plan assignments are not labeled active', async () => {
    setSystemTime(new Date('2026-01-10T12:00:00.000Z'))
    try {
      const admin = await fx.platformUser('admin')
      const ws = await fx.workspace({ plan: 'pro' })
      const futureStart = new Date('2026-01-11T12:00:00.000Z')

      await db
        .update(subscriptionsTable)
        .set({ startedAt: futureStart, endsAt: null })
        .where(eq(subscriptionsTable.restaurantId, ws.restaurant.id))

      const dash = await asUser(admin, () =>
        getAdminDashboard({
          from: new Date('2026-01-01T00:00:00.000Z'),
          to: new Date('2026-02-01T00:00:00.000Z')
        })
      )
      expectData(dash)

      const assignment = dash.data.lists.recentPlanAssignments.find(
        row => row.restaurantName === ws.restaurant.name
      )
      expect(assignment?.isActive).toBe(false)
    } finally {
      setSystemTime()
    }
  })

  test('rejects inverted and unbounded date ranges', async () => {
    const admin = await fx.platformUser('admin')
    const from = new Date('2026-01-10T00:00:00.000Z')
    const to = new Date('2026-01-01T00:00:00.000Z')

    expectValidationError(
      await asUser(admin, () => getAdminDashboard({ from, to }))
    )

    expectServerError(
      await asUser(admin, () =>
        getAdminDashboard({
          from,
          to: new Date(from.getTime() + MAX_DASHBOARD_RANGE_MS + 1)
        })
      ),
      'This date range exceeds 366 days. Select a shorter range.'
    )
  })

  test('regular user cannot load admin dashboard', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const from = new Date(Date.now() - 86400000)
    const to = new Date()

    expectServerError(
      await asUser(ws.owner, () => getAdminDashboard({ from, to })),
      'Forbidden'
    )
  })

  test('order charts exclude sample orders', async () => {
    setSystemTime(new Date('2026-03-15T12:00:00.000Z'))
    try {
      const admin = await fx.platformUser('admin')
      const realWs = await fx.workspace({ plan: 'pro' })
      const demoWs = await fx.workspace({ plan: 'pro' })
      const realOps = await fx.ops(realWs.restaurant)
      const demoOps = await fx.ops(demoWs.restaurant)

      await fx.seedOrder(realWs.restaurant, { menuItem: realOps.menuItem })
      await fx.seedOrder(realWs.restaurant, { menuItem: realOps.menuItem })
      await fx.seedOrder(demoWs.restaurant, {
        menuItem: demoOps.menuItem,
        isDemo: true
      })
      await fx.seedOrder(demoWs.restaurant, {
        menuItem: demoOps.menuItem,
        isDemo: true
      })
      await fx.seedOrder(demoWs.restaurant, {
        menuItem: demoOps.menuItem,
        isDemo: true
      })

      const dash = await asUser(admin, () =>
        getAdminDashboard({
          from: new Date('2026-03-01T00:00:00.000Z'),
          to: new Date('2026-04-01T00:00:00.000Z')
        })
      )
      expectData(dash)

      const orderTotal = dash.data.charts.orderVolume.reduce(
        (sum, bucket) => sum + bucket.value,
        0
      )
      expect(orderTotal).toBe(2)

      const top = dash.data.charts.topRestaurants
      expect(top.find(row => row.name === realWs.restaurant.name)?.orders).toBe(
        2
      )
      expect(
        top.find(row => row.name === demoWs.restaurant.name)
      ).toBeUndefined()
    } finally {
      setSystemTime()
    }
  })
})
