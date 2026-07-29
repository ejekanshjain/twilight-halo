import { afterEach, describe, expect, test } from 'bun:test'
import { createSessionOrderAction } from '~/app/(app)/actions/live-sessions'
import { createRestaurantAction } from '~/app/(app)/actions/restaurants'
import { addToCart } from '~/app/(menu)/actions/cart'
import {
  MAX_INITIAL_MENU_ITEMS,
  MAX_INITIAL_TABLES,
  MAX_LINE_ITEM_ADD_ONS,
  MAX_ORDER_ITEMS
} from '~/lib/constants'
import {
  asAnonymous,
  asUser,
  expectValidationError,
  Fixtures
} from '../helpers'

/**
 * Arrays and counts that turn into bind parameters or into rows of a multi-row
 * INSERT. Postgres caps a statement at 65535 parameters, and an oversized
 * request builds in server memory before it ever reaches the database, so each
 * of these has to be rejected by the input schema rather than by the query.
 */
describe('request array bounds', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  // Unique per call so a retried test never collides on the slug.
  let seq = 0
  const restaurantInput = (name: string) => {
    const slug = `bounds-${name}-${Date.now().toString(36)}-${seq++}`
    return {
      name: 'Bounds Cafe',
      slug,
      phone: '9876543210',
      email: `${slug}@example.com`,
      addressLine1: '1 Main St',
      city: 'Mumbai',
      state: 'MH',
      postalCode: '400001',
      country: 'India' as const,
      currencyCode: 'INR' as const,
      timezone: 'Asia/Kolkata',
      gstin: '27AABCU9603R1ZM',
      pan: 'AABCU9603R'
    }
  }

  test('createRestaurant rejects a table count above the cap', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    // Unbounded, this allocates one row object per table before any SQL runs.
    const result = await asUser(ws.owner, () =>
      createRestaurantAction({
        ...restaurantInput('tables'),
        numberOfTables: MAX_INITIAL_TABLES + 1
      })
    )
    expectValidationError(result)
  })

  test('createRestaurant accepts a table count at the cap', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.owner, () =>
      createRestaurantAction({
        ...restaurantInput('tables-ok'),
        numberOfTables: MAX_INITIAL_TABLES
      })
    )
    expect(result?.validationErrors).toBeUndefined()
    if (result?.data?.id) fx.trackRestaurant(result.data.id)
  })

  test('createRestaurant rejects more seed menu items than the cap', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.owner, () =>
      createRestaurantAction({
        ...restaurantInput('menu'),
        numberOfTables: 1,
        menuItems: Array.from(
          { length: MAX_INITIAL_MENU_ITEMS + 1 },
          (_, i) => ({
            name: `Item ${i}`,
            type: 'veg' as const,
            category: { name: 'Drinks' },
            price: 30
          })
        )
      })
    )
    expectValidationError(result)
  })

  test('staff order rejects more line items than the cap', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    const result = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        items: Array.from({ length: MAX_ORDER_ITEMS + 1 }, () => ({
          menuItemId: ops.menuItem.id,
          quantity: 1
        }))
      })
    )
    expectValidationError(result)
  })

  test('guest cart rejects more add-ons than the cap', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    // Unauthenticated path, so this bound is the only thing between a guest
    // and an arbitrarily wide INSERT into cart_item_add_ons.
    const result = await asAnonymous(() =>
      addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1,
        addOnIds: Array.from(
          { length: MAX_LINE_ITEM_ADD_ONS + 1 },
          (_, i) => `addon_${i}`
        )
      })
    )
    expectValidationError(result)
  })
})
