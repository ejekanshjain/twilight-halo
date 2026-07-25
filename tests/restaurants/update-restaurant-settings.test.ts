import { afterEach, describe, expect, test } from 'bun:test'
import { updateRestaurantSettingsAction } from '~/app/(app)/actions/restaurants'
import {
  asUser,
  expectData,
  expectNoData,
  Fixtures,
  getRestaurantById,
  restaurantSettingsInput
} from '../helpers'

describe('updateRestaurantSettingsAction', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('owner can update restaurant settings on a pro plan', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { name: 'Original Name', enableOrdering: false }
    })

    const result = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, {
          name: 'Updated Cafe',
          phone: '9876543210',
          email: 'updated@example.com',
          addressLine1: '456 New Road',
          city: 'Pune',
          postalCode: '411001',
          enableOrdering: true
        })
      )
    )

    expectData<NonNullable<(typeof result)['data']>>(result)
    expect(result.data.name).toBe('Updated Cafe')
    expect(result.data.city).toBe('Pune')
    expect(result.data.enableOrdering).toBe(true)

    const persisted = await getRestaurantById(ws.restaurant.id)
    expect(persisted?.name).toBe('Updated Cafe')
    expect(persisted?.enableOrdering).toBe(true)
  })

  test('staff cannot update restaurant settings', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.staff, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, { name: 'Hacked Name' })
      )
    )

    expectNoData(result)

    const persisted = await getRestaurantById(ws.restaurant.id)
    expect(persisted?.name).toBe(ws.restaurant.name)
  })

  test('admin can update restaurant settings', async () => {
    const ws = await fx.workspace({ plan: 'ultimate' })

    const result = await asUser(ws.admin, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, {
          name: 'Admin Updated',
          enableOrdering: true,
          enablePayment: true
        })
      )
    )

    expectData<NonNullable<(typeof result)['data']>>(result)
    expect(result.data.name).toBe('Admin Updated')
  })

  test('essentials plan blocks enabling ordering', async () => {
    const ws = await fx.workspace({ plan: 'essentials' })

    const result = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, { enableOrdering: true })
      )
    )

    expectNoData(result)

    const persisted = await getRestaurantById(ws.restaurant.id)
    expect(persisted?.enableOrdering).toBe(false)
  })
})
