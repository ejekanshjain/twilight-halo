import { afterEach, describe, expect, test } from 'bun:test'
import { and, eq } from 'drizzle-orm'
import { getPlans } from '~/app/(admin)/actions/plans'
import {
  assignRestaurantPlan,
  getAssignablePlans,
  getDistinctCities,
  getDistinctCountries,
  getRestaurants
} from '~/app/(admin)/actions/restaurants'
import { getRestaurantSettingsAction } from '~/app/(app)/actions/restaurants'
import { db } from '~/db'
import { subscriptionsTable } from '~/db/schema'
import { activePlanAssignmentWhere } from '~/lib/plan-assignments'
import { asUser, expectData, expectServerError, Fixtures } from '../helpers'

async function activeAssignments(restaurantId: string) {
  return db.query.subscriptionsTable.findMany({
    where: and(
      eq(subscriptionsTable.restaurantId, restaurantId),
      activePlanAssignmentWhere()
    ),
    columns: { id: true, planId: true }
  })
}

describe('admin restaurants & plans', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('admin can list restaurants including fixture workspace', async () => {
    const admin = await fx.platformUser('admin')
    const ws = await fx.workspace({ plan: 'pro' })

    const list = await asUser(admin, () =>
      getRestaurants({
        page: 1,
        limit: 100,
        search: ws.restaurant.slug
      })
    )
    expectData(list)
    expect(list.data[0].some(r => r.id === ws.restaurant.id)).toBe(true)
    const row = list.data[0].find(r => r.id === ws.restaurant.id)!
    expect(row.plan?.id).toBe(ws.plan.id)
  })

  test('admin can list plans and assignable plans', async () => {
    const admin = await fx.platformUser('admin')
    // Ensure a non-trial active plan exists via workspace
    const ws = await fx.workspace({ plan: 'pro' })

    const plans = await asUser(admin, () =>
      getPlans({ page: 1, limit: 100, search: ws.plan.code })
    )
    expectData(plans)
    expect(plans.data[0].some(p => p.id === ws.plan.id)).toBe(true)

    const assignable = await asUser(admin, () => getAssignablePlans())
    expectData(assignable)
    expect(assignable.data.some(p => p.id === ws.plan.id)).toBe(true)
  })

  test('admin can reassign restaurant plan in a transaction', async () => {
    const admin = await fx.platformUser('admin')
    const ws = await fx.workspace({ plan: 'pro' })
    // Second plan to switch to
    const other = await fx.workspace({ plan: 'ultimate' })

    const assigned = await asUser(admin, () =>
      assignRestaurantPlan({
        restaurantId: ws.restaurant.id,
        planId: other.plan.id
      })
    )
    expectData(assigned)
    expect(assigned.data.id).toBe(ws.restaurant.id)

    // Admin list should show the new plan on the restaurant
    const listed = await asUser(admin, () =>
      getRestaurants({
        page: 1,
        limit: 20,
        search: ws.restaurant.slug
      })
    )
    expectData(listed)
    const row = listed.data[0].find(r => r.id === ws.restaurant.id)
    expect(row?.plan?.id).toBe(other.plan.id)
    expect(row?.plan?.name).toBe(other.plan.name)

    // Restaurant settings expose plan feature flags (not plan id)
    const settings = await asUser(ws.owner, () =>
      getRestaurantSettingsAction(ws.restaurant.id)
    )
    expectData(settings)
    expect(settings.data.plan?.name).toBe(other.plan.name)
    expect(settings.data.plan?.enableTheme).toBe(true)

    // Clear plan assignment (null)
    const cleared = await asUser(admin, () =>
      assignRestaurantPlan({
        restaurantId: ws.restaurant.id,
        planId: null
      })
    )
    expectData(cleared)

    const afterClear = await asUser(admin, () =>
      getRestaurants({
        page: 1,
        limit: 20,
        search: ws.restaurant.slug
      })
    )
    expectData(afterClear)
    expect(
      afterClear.data[0].find(r => r.id === ws.restaurant.id)?.plan
    ).toBeNull()

    // Re-assign original
    expectData(
      await asUser(admin, () =>
        assignRestaurantPlan({
          restaurantId: ws.restaurant.id,
          planId: ws.plan.id
        })
      )
    )
  })

  test('assign plan rejects unknown restaurant and inactive/missing plan', async () => {
    const admin = await fx.platformUser('admin')
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(admin, () =>
        assignRestaurantPlan({
          restaurantId: 'restaurant_does_not_exist',
          planId: ws.plan.id
        })
      ),
      'not found'
    )

    expectServerError(
      await asUser(admin, () =>
        assignRestaurantPlan({
          restaurantId: ws.restaurant.id,
          planId: 'plan_does_not_exist'
        })
      ),
      'not available'
    )
  })

  test('assigning over an empty restaurant leaves a single active plan', async () => {
    const admin = await fx.platformUser('admin')
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'ultimate' })

    await db
      .delete(subscriptionsTable)
      .where(eq(subscriptionsTable.restaurantId, ws.restaurant.id))

    expectData(
      await asUser(admin, () =>
        assignRestaurantPlan({
          restaurantId: ws.restaurant.id,
          planId: other.plan.id
        })
      )
    )

    const active = await activeAssignments(ws.restaurant.id)
    expect(active).toHaveLength(1)
    expect(active[0]?.planId).toBe(other.plan.id)
  })

  // True concurrency needs real Postgres; PGlite is single-connection.
  test.skipIf(process.env.TEST_DATABASE !== 'postgres')(
    'concurrent plan assignments leave exactly one active plan',
    async () => {
      const adminA = await fx.platformUser('admin')
      const adminB = await fx.platformUser('admin')
      const ws = await fx.workspace({ plan: 'pro' })
      const other = await fx.workspace({ plan: 'ultimate' })

      await db
        .delete(subscriptionsTable)
        .where(eq(subscriptionsTable.restaurantId, ws.restaurant.id))

      const [first, second] = await Promise.all([
        asUser(adminA, () =>
          assignRestaurantPlan({
            restaurantId: ws.restaurant.id,
            planId: ws.plan.id
          })
        ),
        asUser(adminB, () =>
          assignRestaurantPlan({
            restaurantId: ws.restaurant.id,
            planId: other.plan.id
          })
        )
      ])

      expectData(first)
      expectData(second)

      const active = await activeAssignments(ws.restaurant.id)
      expect(active).toHaveLength(1)
      const activePlanId = active[0]!.planId
      expect([ws.plan.id, other.plan.id]).toContain(activePlanId)

      const listed = await asUser(adminA, () =>
        getRestaurants({
          page: 1,
          limit: 20,
          search: ws.restaurant.slug
        })
      )
      expectData(listed)
      const row = listed.data[0].find(r => r.id === ws.restaurant.id)
      expect(row?.plan?.id).toBe(activePlanId)
    }
  )

  test('admin can load distinct cities and countries', async () => {
    const admin = await fx.platformUser('admin')
    await fx.workspace({
      plan: 'pro',
      restaurant: { city: 'Mumbai', country: 'IN' }
    })

    const cities = await asUser(admin, () =>
      getDistinctCities({ page: 1, limit: 50, search: 'Mum' })
    )
    expectData(cities)
    expect(cities.data.some(c => c.value === 'Mumbai')).toBe(true)

    const countries = await asUser(admin, () =>
      getDistinctCountries({ page: 1, limit: 50 })
    )
    expectData(countries)
    expect(countries.data.some(c => c.value === 'IN')).toBe(true)
  })
})
