import { afterEach, describe, expect, test } from 'bun:test'
import { getMenuItemsAction } from '~/app/(app)/actions/menu'
import {
  createRestaurantAction,
  deleteRestaurantAction,
  getRestaurantSettingsAction
} from '~/app/(app)/actions/restaurants'
import { getTablesAction } from '~/app/(app)/actions/tables'
import { getTaxClassOptionsAction } from '~/app/(app)/actions/tax-classes'
import {
  asAnonymous,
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

  test('anonymous cannot create a restaurant', async () => {
    const result = await asAnonymous(() =>
      createRestaurantAction({
        name: 'Anon Cafe',
        slug: `anon-${Date.now().toString(36)}`,
        phone: '9876543210',
        email: 'anon@example.com',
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
    expectServerError(result, 'Unauthorized')
  })

  test('create restaurant transaction seeds tables, menu, and India tax classes', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const slug = `seeded-${Date.now().toString(36)}`

    const created = await asUser(ws.owner, () =>
      createRestaurantAction({
        name: 'Seeded Kitchen',
        slug,
        phone: '9876543210',
        email: 'seeded@example.com',
        addressLine1: '9 Market Rd',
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
        numberOfTables: 4,
        menuItems: [
          {
            name: 'Idli',
            type: 'veg',
            category: { name: 'Breakfast' },
            price: 40
          },
          {
            name: 'Dosa',
            type: 'veg',
            category: { name: 'Breakfast' },
            price: 60
          },
          {
            name: 'Coffee',
            type: 'veg',
            category: { name: 'Drinks' },
            price: 25
          }
        ]
      })
    )
    expectData<NonNullable<(typeof created)['data']>>(created)
    fx.trackRestaurant(created.data.id)

    const tables = await asUser(ws.owner, () =>
      getTablesAction({
        restaurantId: created.data.id,
        page: 1,
        limit: 20
      })
    )
    expectData(tables)
    expect(tables.data[1]).toBe(4)

    const menu = await asUser(ws.owner, () =>
      getMenuItemsAction({
        restaurantId: created.data.id,
        page: 1,
        limit: 20
      })
    )
    expectData(menu)
    expect(menu.data[1]).toBe(3)
    expect(menu.data[0].every(i => i.isTaxable)).toBe(true)

    const taxOptions = await asUser(ws.owner, () =>
      getTaxClassOptionsAction(created.data.id)
    )
    expectData(taxOptions)
    expect(taxOptions.data.length).toBeGreaterThan(0)
  })
})

describe('restaurant lifecycle security (auth, RBAC)', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('outsider cannot delete or load settings for another restaurant', async () => {
    const victim = await fx.workspace({ plan: 'pro' })
    const outsider = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(outsider.owner, () =>
        getRestaurantSettingsAction(victim.restaurant.id)
      )
    )
    expectServerError(
      await asUser(outsider.owner, () =>
        deleteRestaurantAction(victim.restaurant.id)
      )
    )
  })

  test('admin can manage categories but cannot delete restaurant', async () => {
    const { upsertCategoryAction } =
      await import('~/app/(app)/actions/categories')
    const { transferOwnershipAction } =
      await import('~/app/(app)/actions/members')
    const ws = await fx.workspace({ plan: 'pro' })

    expectData(
      await asUser(ws.admin, () =>
        upsertCategoryAction({
          restaurantId: ws.restaurant.id,
          name: 'Admin Cat',
          sortOrder: 0
        })
      )
    )
    expectServerError(
      await asUser(ws.admin, () => deleteRestaurantAction(ws.restaurant.id))
    )
    expectServerError(
      await asUser(ws.admin, () =>
        transferOwnershipAction({
          restaurantId: ws.restaurant.id,
          newOwnerUserId: ws.staff.id,
          confirmation: 'TRANSFER'
        })
      )
    )
  })
})
