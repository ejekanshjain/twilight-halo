import { afterEach, describe, expect, test } from 'bun:test'
import { getRestaurantQuotaUsage } from '~/app/(app)/actions/dashboard'
import { upsertTableAction } from '~/app/(app)/actions/tables'
import {
  menuCategoryLimit,
  UNLIMITED,
  type PlanUsageKey,
  type PlanUsageMetric
} from '~/lib/plan-usage'
import { asUser, expectData, expectServerError, Fixtures } from '../helpers'

type Usage = { planName: string; metrics: PlanUsageMetric[] }

const metric = (usage: Usage, key: PlanUsageKey) => {
  const found = usage.metrics.find(row => row.key === key)
  if (!found) throw new Error(`No usage metric for ${key}`)
  return found
}

describe('plan quota usage', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('reports usage against every limit the plan enforces', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, {
      maxTables: 10,
      maxMenuItems: 40,
      maxStaffUsers: 5,
      maxOrdersPerMonth: 100,
      maxStorageMb: 500
    })
    // One table, one category, one menu item, one open session.
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      tableId: ops.table.id,
      sessionId: ops.session.id
    })

    const result = await asUser(ws.owner, () =>
      getRestaurantQuotaUsage({ restaurantId: ws.restaurant.id })
    )
    expectData<Usage>(result)

    const usage = result.data
    expect(usage.planName).toBe(ws.plan.name)

    expect(metric(usage, 'tables')).toEqual({
      key: 'tables',
      used: 1,
      limit: 10,
      unit: 'count'
    })
    expect(metric(usage, 'menuItems').used).toBe(1)
    expect(metric(usage, 'menuItems').limit).toBe(40)
    expect(metric(usage, 'menuCategories').used).toBe(1)
    expect(metric(usage, 'menuCategories').limit).toBe(menuCategoryLimit(40))
    expect(metric(usage, 'orders').used).toBe(1)
    expect(metric(usage, 'orders').limit).toBe(100)

    // The workspace fixture adds one admin and one staff member.
    expect(metric(usage, 'staff').used).toBe(2)
    expect(metric(usage, 'staff').limit).toBe(5)

    // Storage is reported in bytes at both ends, so the panel formats one unit.
    const storage = metric(usage, 'storage')
    expect(storage.unit).toBe('bytes')
    expect(storage.used).toBe(0)
    expect(storage.limit).toBe(500 * 1024 * 1024)
  })

  test('inactive tables are omitted from the tables usage count', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { maxTables: 10 })
    const ops = await fx.ops(ws.restaurant)

    expectData(
      await asUser(ws.owner, () =>
        upsertTableAction({
          id: ops.table.id,
          restaurantId: ws.restaurant.id,
          name: ops.table.name,
          capacity: ops.table.capacity ?? 4,
          isActive: false
        })
      )
    )

    const result = await asUser(ws.owner, () =>
      getRestaurantQuotaUsage({ restaurantId: ws.restaurant.id })
    )
    expectData<Usage>(result)
    expect(metric(result.data, 'tables').used).toBe(0)
  })

  test('carries the unlimited sentinel through untouched', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, {
      maxTables: UNLIMITED,
      maxMenuItems: UNLIMITED,
      maxStorageMb: UNLIMITED
    })
    await fx.ops(ws.restaurant)

    const result = await asUser(ws.owner, () =>
      getRestaurantQuotaUsage({ restaurantId: ws.restaurant.id })
    )
    expectData<Usage>(result)

    for (const key of ['tables', 'menuItems', 'menuCategories', 'storage']) {
      expect(metric(result.data, key as PlanUsageKey).limit).toBe(UNLIMITED)
    }
  })

  test('admins may read it and staff may not', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.ops(ws.restaurant)

    const asAdmin = await asUser(ws.admin, () =>
      getRestaurantQuotaUsage({ restaurantId: ws.restaurant.id })
    )
    expectData<Usage>(asAdmin)

    expectServerError(
      await asUser(ws.staff, () =>
        getRestaurantQuotaUsage({ restaurantId: ws.restaurant.id })
      )
    )
  })

  test('a member of another restaurant is refused', async () => {
    const mine = await fx.workspace({ plan: 'pro' })
    const theirs = await fx.workspace({ plan: 'pro' })
    await fx.ops(theirs.restaurant)

    expectServerError(
      await asUser(mine.owner, () =>
        getRestaurantQuotaUsage({ restaurantId: theirs.restaurant.id })
      )
    )
  })
})
