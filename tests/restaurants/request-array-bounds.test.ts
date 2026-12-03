import { afterEach, describe, expect, test } from 'bun:test'
import { upsertCategoryAction } from '~/app/(app)/actions/categories'
import { getRestaurantDashboard } from '~/app/(app)/actions/dashboard'
import { createFeedbackAction } from '~/app/(app)/actions/feedbacks'
import { getInvoicesAction } from '~/app/(app)/actions/invoices'
import {
  createSessionOrderAction,
  startTableSessionAction
} from '~/app/(app)/actions/live-sessions'
import { getMenuItemsAction } from '~/app/(app)/actions/menu'
import {
  getOrderByIdAction,
  getOrdersAction,
  updateOrderItemsAction
} from '~/app/(app)/actions/orders'
import { createRestaurantAction } from '~/app/(app)/actions/restaurants'
import { getReviews } from '~/app/(app)/actions/reviews'
import {
  deleteTableAction,
  getTablesAction,
  upsertTableAction
} from '~/app/(app)/actions/tables'
import { addToCart } from '~/app/(menu)/actions/cart'
import {
  MAX_FILTER_VALUES,
  MAX_INITIAL_MENU_ITEMS,
  MAX_INITIAL_TABLES,
  MAX_LINE_ITEM_ADD_ONS,
  MAX_ORDER_ITEM_QUANTITY,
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
      country: 'IN' as const,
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
            price: '30'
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

  test('staff order rejects a quantity above the cap', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    const result = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        items: [
          {
            menuItemId: ops.menuItem.id,
            quantity: MAX_ORDER_ITEM_QUANTITY + 1
          }
        ]
      })
    )
    expectValidationError(result)
  })

  test('updateOrderItems rejects more line items than the cap', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.staff, () =>
      updateOrderItemsAction({
        orderId: 'ord_bounds',
        restaurantId: ws.restaurant.id,
        items: Array.from({ length: MAX_ORDER_ITEMS + 1 }, (_, i) => ({
          id: `item_${i}`,
          quantity: 1
        }))
      })
    )
    expectValidationError(result)
  })

  test('updateOrderItems rejects a quantity above the cap', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.staff, () =>
      updateOrderItemsAction({
        orderId: 'ord_bounds',
        restaurantId: ws.restaurant.id,
        items: [{ id: 'item_1', quantity: MAX_ORDER_ITEM_QUANTITY + 1 }]
      })
    )
    expectValidationError(result)
  })

  test('invoice list rejects more filter values than the cap', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const tooMany = <T>(value: T) =>
      Array.from({ length: MAX_FILTER_VALUES + 1 }, () => value)

    for (const filters of [
      { status: tooMany('issued' as const) },
      { settlementStatus: tooMany('paid' as const) },
      { refundStatus: tooMany('none' as const) }
    ]) {
      expectValidationError(
        await asUser(ws.staff, () =>
          getInvoicesAction({ restaurantId: ws.restaurant.id, filters })
        )
      )
    }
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
        tableCode: ops.table.code,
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

describe('request pagination and identity validation', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('page 0 and limit outside 10–100 are rejected on list actions', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    // Heterogeneous action results: keep the list untyped so the loop stays simple.
    const listCalls: Array<() => Promise<unknown>> = [
      () =>
        getOrdersAction({
          restaurantId: ws.restaurant.id,
          page: 0,
          limit: 10
        }),
      () =>
        getOrdersAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 101
        }),
      () =>
        getMenuItemsAction({
          restaurantId: ws.restaurant.id,
          page: 0,
          limit: 10
        }),
      () =>
        getTablesAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 101
        }),
      () =>
        getInvoicesAction({
          restaurantId: ws.restaurant.id,
          page: -1,
          limit: 10
        }),
      () =>
        getReviews({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 5
        })
    ]

    for (const call of listCalls) {
      expectValidationError(
        (await asUser(ws.owner, call)) as {
          data?: unknown
          serverError?: string
          validationErrors?: unknown
        }
      )
    }
  })

  test('empty restaurantId is rejected across mutate and list actions', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const calls: Array<() => Promise<unknown>> = [
      () =>
        upsertTableAction({
          restaurantId: '',
          name: 'X',
          capacity: 2,
          isActive: true
        }),
      () =>
        upsertCategoryAction({
          restaurantId: '   ',
          name: 'X',
          sortOrder: 0
        }),
      () =>
        getOrdersAction({
          restaurantId: '',
          page: 1,
          limit: 10
        }),
      () =>
        createFeedbackAction({
          restaurantId: '',
          rating: 5,
          comment: 'hi'
        }),
      () =>
        startTableSessionAction({
          restaurantId: '',
          tableId: 'anything'
        })
    ]

    for (const call of calls) {
      expectValidationError(
        (await asUser(ws.owner, call)) as {
          data?: unknown
          serverError?: string
          validationErrors?: unknown
        }
      )
    }
  })

  test('overlong free-text ids are rejected by stringValidation', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const longId = 'x'.repeat(256)

    expectValidationError(
      await asUser(ws.staff, () =>
        getOrderByIdAction({
          orderId: longId,
          restaurantId: ws.restaurant.id
        })
      )
    )
    expectValidationError(
      await asUser(ws.owner, () =>
        deleteTableAction({
          id: longId,
          restaurantId: ws.restaurant.id
        })
      )
    )
    expectValidationError(
      await asUser(ws.staff, () => getMenuItemsAction({ restaurantId: longId }))
    )
    expectValidationError(
      await asUser(ws.owner, () =>
        getRestaurantDashboard({
          restaurantId: longId,
          from: new Date('2026-03-01T00:00:00Z'),
          to: new Date('2026-03-02T00:00:00Z')
        })
      )
    )
  })
})
