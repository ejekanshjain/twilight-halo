import { afterEach, describe, expect, test } from 'bun:test'
import {
  createRestaurantAction,
  deleteRestaurantAction,
  getRestaurantSettingsAction
} from '~/app/(app)/actions/restaurants'
import {
  asUser,
  expectData,
  expectServerError,
  Fixtures
} from '../helpers'

describe('restaurant lifecycle', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('authenticated user can create a restaurant and becomes owner', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const slug = `new-rest-${Date.now().toString(36)}`

    const created = await asUser(ws.owner, () =>
      createRestaurantAction({
        name: 'Brand New Cafe',
        slug,
        phone: '9876543210',
        email: 'new@example.com',
        addressLine1: '1 Main St',
        addressLine2: '',
        city: 'Mumbai',
        state: 'MH',
        postalCode: '400001',
        country: 'India',
        currencyCode: 'INR',
        timezone: 'Asia/Kolkata',
        gstin: '27AABCU9603R1ZM',
        pan: 'AABCU9603R',
        billingEmail: '',
        numberOfTables: 3,
        menuItems: [
          {
            name: 'Chai',
            type: 'veg',
            category: { name: 'Drinks' },
            price: 30
          }
        ]
      })
    )
    expectData<NonNullable<(typeof created)['data']>>(created)
    expect(created.data.id).toBeTruthy()
    expect(created.data.slug).toBe(slug)
    fx.trackRestaurant(created.data.id)

    const settings = await asUser(ws.owner, () =>
      getRestaurantSettingsAction(created.data.id)
    )
    expectData(settings)
    expect(settings.data.restaurant.slug).toBe(slug)
    expect(settings.data.restaurant.isOwner).toBe(true)
  })

  test('duplicate slug is rejected', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.owner, () =>
      createRestaurantAction({
        name: 'Dup',
        slug: ws.restaurant.slug,
        phone: '9876543210',
        email: 'dup@example.com',
        addressLine1: '1 St',
        city: 'Mumbai',
        state: 'MH',
        postalCode: '400001',
        country: 'India',
        currencyCode: 'INR',
        timezone: 'Asia/Kolkata',
        gstin: '27AABCU9603R1ZM',
        pan: 'AABCU9603R',
        numberOfTables: 1
      })
    )
    // createRestaurant catches errors and returns null
    expect(result?.data ?? null).toBeNull()
  })

  test('only owner can delete restaurant', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.admin, () => deleteRestaurantAction(ws.restaurant.id))
    )

    expectServerError(
      await asUser(ws.staff, () => deleteRestaurantAction(ws.restaurant.id))
    )

    const deleted = await asUser(ws.owner, () =>
      deleteRestaurantAction(ws.restaurant.id)
    )
    expect(deleted?.serverError).toBeUndefined()
    fx.untrackRestaurant(ws.restaurant.id)
  })
})
