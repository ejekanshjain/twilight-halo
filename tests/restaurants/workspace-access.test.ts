import { afterEach, describe, expect, test } from 'bun:test'
import {
  getRestaurantById,
  getRestaurants
} from '~/app/(app)/actions/restaurants'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  Fixtures
} from '../helpers'

describe('workspace restaurant access', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('member can list their restaurants and load by id', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })

    const list = await asUser(ws.owner, () => getRestaurants())
    expectData(list)
    expect(list.data!.some(r => r.id === ws.restaurant.id)).toBe(true)
    expect(list.data!.some(r => r.id === other.restaurant.id)).toBe(false)
    expect(list.data!.find(r => r.id === ws.restaurant.id)?.role).toBe('owner')

    const byId = await asUser(ws.staff, () =>
      getRestaurantById(ws.restaurant.id)
    )
    expectData(byId)
    expect(byId.data!.id).toBe(ws.restaurant.id)
    expect(byId.data!.role).toBe('staff')
    expect(byId.data!.slug).toBe(ws.restaurant.slug)
  })

  test('outsider gets no restaurant by id; anonymous is unauthorized', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const outsider = await fx.workspace({ plan: 'pro' })

    const missing = await asUser(outsider.owner, () =>
      getRestaurantById(ws.restaurant.id)
    )
    // Action returns undefined data when not a member (no row)
    expect(missing?.data ?? null).toBeFalsy()

    expectServerError(await asAnonymous(() => getRestaurants()), 'Unauthorized')
    expectServerError(
      await asAnonymous(() => getRestaurantById(ws.restaurant.id)),
      'Unauthorized'
    )
  })
})
