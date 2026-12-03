import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { getRestaurantDashboard } from '~/app/(app)/actions/dashboard'
import { createFeedbackAction } from '~/app/(app)/actions/feedbacks'
import {
  createInvoiceFromOrdersAction,
  recordPaymentAction
} from '~/app/(app)/actions/invoices'
import { updateOrderStatusAction } from '~/app/(app)/actions/orders'
import { getReviews } from '~/app/(app)/actions/reviews'
import { addToCart } from '~/app/(menu)/actions/cart'
import { createOrderAction } from '~/app/(menu)/actions/order'
import { submitOrderReviewAction } from '~/app/(menu)/actions/review'
import { db } from '~/db'
import {
  menuCategoriesTable,
  menuItemsTable,
  orderReviewsTable,
  restaurantsTable,
  salesOrdersTable
} from '~/db/schema'
import { MAX_DASHBOARD_RANGE_MS } from '~/lib/dashboard-metrics'
import { endOfDayInTimeZone, startOfDayInTimeZone } from '~/lib/timezone'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  expectValidationError,
  Fixtures
} from '../helpers'

describe('dashboard', () => {
  const fx = new Fixtures()
  afterEach(() => {
    setSystemTime()
    return fx.cleanup()
  })

  test('any member can load dashboard; staff may not see financials', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      total: '100.00',
      status: 'completed'
    })

    const from = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    const to = new Date(Date.now() + 24 * 60 * 60 * 1000)

    const staffDash = await asUser(ws.staff, () =>
      getRestaurantDashboard({
        restaurantId: ws.restaurant.id,
        from,
        to
      })
    )
    expectData(staffDash)
    expect(staffDash.data).toBeTruthy()

    const ownerDash = await asUser(ws.owner, () =>
      getRestaurantDashboard({
        restaurantId: ws.restaurant.id,
        from,
        to
      })
    )
    expectData(ownerDash)
  })

  test('needsAttention keeps the oldest open orders when more than eight are active', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '10.00' })
    const menuItem = {
      id: ops.menuItem.id,
      name: ops.menuItem.name,
      price: '10.00'
    }

    const base = Date.now() - 60_000
    const seeded: string[] = []
    for (let i = 0; i < 10; i++) {
      const order = await fx.seedOrder(ws.restaurant, {
        menuItem,
        total: '10.00',
        status: 'pending'
      })
      await db
        .update(salesOrdersTable)
        .set({ createdAt: new Date(base + i * 1000) })
        .where(eq(salesOrdersTable.id, order.id))
      seeded.push(order.id)
    }

    const from = new Date(base - 24 * 60 * 60 * 1000)
    const to = new Date(Date.now() + 24 * 60 * 60 * 1000)
    const dash = await asUser(ws.owner, () =>
      getRestaurantDashboard({
        restaurantId: ws.restaurant.id,
        from,
        to
      })
    )
    expectData(dash)

    const attentionIds = dash.data.operational.needsAttention.map(o => o.id)
    expect(attentionIds).toHaveLength(8)
    expect(attentionIds).toEqual(seeded.slice(0, 8))
  })

  test('staff redacts financials and needsAttention totals; managers see revenue', async () => {
    setSystemTime(new Date('2026-03-15T12:00:00.000Z'))
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const menuItem = {
      id: ops.menuItem.id,
      name: ops.menuItem.name,
      price: '100.00'
    }

    await fx.seedOrder(ws.restaurant, {
      menuItem,
      total: '100.00',
      status: 'completed'
    })
    await fx.seedOrder(ws.restaurant, {
      menuItem,
      total: '75.00',
      status: 'pending'
    })

    const from = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    const to = new Date(Date.now() + 24 * 60 * 60 * 1000)
    const range = { restaurantId: ws.restaurant.id, from, to }

    const staffDash = await asUser(ws.staff, () =>
      getRestaurantDashboard(range)
    )
    expectData(staffDash)
    expect(staffDash.data.role).toBe('staff')
    expect(staffDash.data.canSeeFinancials).toBe(false)
    expect(staffDash.data.financial).toBeNull()
    expect(staffDash.data.operational.needsAttention.length).toBeGreaterThan(0)
    for (const item of staffDash.data.operational.needsAttention) {
      expect(item.total).toBeNull()
      expect(item.source).toBeTruthy()
    }

    for (const manager of [ws.owner, ws.admin] as const) {
      const dash = await asUser(manager, () => getRestaurantDashboard(range))
      expectData(dash)
      expect(dash.data.canSeeFinancials).toBe(true)
      expect(dash.data.financial).not.toBeNull()
      expect(dash.data.financial?.revenue).toBe(100)
      expect(dash.data.financial?.orders).toBe(2)
      expect(dash.data.financial?.averageOrderValue).toBe(100)
      expect(dash.data.operational.needsAttention.length).toBeGreaterThan(0)
      for (const item of dash.data.operational.needsAttention) {
        expect(item.total).toBe(75)
      }
    }
  })

  test('operational dashboard breaks orders down by source', async () => {
    setSystemTime(new Date('2026-03-15T12:00:00.000Z'))
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '40.00' })
    const menuItem = {
      id: ops.menuItem.id,
      name: ops.menuItem.name,
      price: '40.00'
    }

    await fx.seedOrder(ws.restaurant, {
      menuItem,
      total: '40.00',
      source: 'qr',
      status: 'completed'
    })
    await fx.seedOrder(ws.restaurant, {
      menuItem,
      total: '40.00',
      source: 'staff',
      status: 'pending'
    })

    const from = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    const to = new Date(Date.now() + 24 * 60 * 60 * 1000)
    const dash = await asUser(ws.owner, () =>
      getRestaurantDashboard({ restaurantId: ws.restaurant.id, from, to })
    )
    expectData(dash)

    const bySource = new Map(
      dash.data.operational.orderSourceBreakdown.map(row => [
        row.source,
        row.count
      ])
    )
    expect(bySource.get('qr')).toBe(1)
    expect(bySource.get('staff')).toBe(1)
  })

  test('revenue breakdowns only count completed orders, like the Revenue KPI', async () => {
    setSystemTime(new Date('2026-03-15T12:00:00.000Z'))
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })

    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00',
        categoryName: 'Starters'
      },
      total: '100.00',
      status: 'completed'
    })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00',
        categoryName: 'Starters'
      },
      total: '100.00',
      status: 'pending'
    })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00',
        categoryName: 'Starters'
      },
      total: '100.00',
      status: 'cancelled'
    })

    const from = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    const to = new Date(Date.now() + 24 * 60 * 60 * 1000)
    const range = { restaurantId: ws.restaurant.id, from, to }

    const dash = await asUser(ws.owner, () => getRestaurantDashboard(range))
    expectData(dash)
    expect(dash.data.financial?.revenue).toBe(100)
    expect(dash.data.financial?.revenueByCategory).toEqual([
      { category: 'Starters', revenue: 100 }
    ])
    expect(dash.data.financial?.topItemsByRevenue).toEqual([
      { name: ops.menuItem.name, revenue: 100 }
    ])
    expect(dash.data.financial?.orders).toBe(3)
  })

  test('revenue by category reads the order snapshot, not live menu data', async () => {
    setSystemTime(new Date('2026-03-15T12:00:00.000Z'))
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00',
        categoryName: 'Starters'
      },
      total: '100.00',
      status: 'completed'
    })

    const from = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
    const to = new Date(Date.now() + 24 * 60 * 60 * 1000)
    const range = { restaurantId: ws.restaurant.id, from, to }

    const before = await asUser(ws.owner, () => getRestaurantDashboard(range))
    expectData(before)
    expect(before.data.financial?.revenueByCategory).toEqual([
      { category: 'Starters', revenue: 100 }
    ])

    await db
      .update(menuCategoriesTable)
      .set({ name: 'Small Plates' })
      .where(eq(menuCategoriesTable.id, ops.category.id))
    await db
      .delete(menuItemsTable)
      .where(eq(menuItemsTable.id, ops.menuItem.id))

    const after = await asUser(ws.owner, () => getRestaurantDashboard(range))
    expectData(after)
    expect(after.data.financial?.revenueByCategory).toEqual([
      { category: 'Starters', revenue: 100 }
    ])
  })

  test('pending preparing and ready cards ignore the date range', async () => {
    setSystemTime(new Date('2026-03-15T12:00:00.000Z'))
    try {
      const ws = await fx.workspace({ plan: 'pro' })
      await db
        .update(restaurantsTable)
        .set({ timezone: 'UTC' })
        .where(eq(restaurantsTable.id, ws.restaurant.id))

      const ops = await fx.ops(ws.restaurant, { menuPrice: '40.00' })
      const menuItem = {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '40.00'
      }

      const pending = await fx.seedOrder(ws.restaurant, {
        menuItem,
        total: '40.00',
        status: 'pending'
      })
      const preparing = await fx.seedOrder(ws.restaurant, {
        menuItem,
        total: '40.00',
        status: 'preparing'
      })
      const ready = await fx.seedOrder(ws.restaurant, {
        menuItem,
        total: '40.00',
        status: 'ready'
      })
      await fx.seedOrder(ws.restaurant, {
        menuItem,
        total: '40.00',
        status: 'completed'
      })

      const yesterday = new Date('2026-03-14T15:00:00.000Z')
      await db
        .update(salesOrdersTable)
        .set({ createdAt: yesterday, updatedAt: yesterday })
        .where(eq(salesOrdersTable.id, pending.id))
      await db
        .update(salesOrdersTable)
        .set({ createdAt: yesterday, updatedAt: yesterday })
        .where(eq(salesOrdersTable.id, preparing.id))
      await db
        .update(salesOrdersTable)
        .set({ createdAt: yesterday, updatedAt: yesterday })
        .where(eq(salesOrdersTable.id, ready.id))

      const dash = await asUser(ws.owner, () =>
        getRestaurantDashboard({
          restaurantId: ws.restaurant.id,
          from: new Date('2026-03-15T00:00:00.000Z'),
          to: new Date('2026-03-15T12:00:00.000Z')
        })
      )
      expectData(dash)
      expect(dash.data.operational.activeOrders).toEqual({
        pending: 1,
        preparing: 1,
        ready: 1
      })
      expect(
        dash.data.operational.orderStatusBreakdown.find(
          row => row.status === 'pending'
        )
      ).toBeUndefined()
    } finally {
      setSystemTime()
    }
  })

  test('revenue delta compares the same elapsed clock window', async () => {
    setSystemTime(new Date('2026-03-15T10:00:00.000Z'))
    try {
      const ws = await fx.workspace({ plan: 'pro' })
      await db
        .update(restaurantsTable)
        .set({ timezone: 'UTC' })
        .where(eq(restaurantsTable.id, ws.restaurant.id))

      const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
      const menuItem = {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      }

      const morningToday = await fx.seedOrder(ws.restaurant, {
        menuItem,
        total: '100.00',
        status: 'completed'
      })
      const morningYesterday = await fx.seedOrder(ws.restaurant, {
        menuItem,
        total: '100.00',
        status: 'completed'
      })
      const eveningYesterday = await fx.seedOrder(ws.restaurant, {
        menuItem,
        total: '100.00',
        status: 'completed'
      })

      await db
        .update(salesOrdersTable)
        .set({
          createdAt: new Date('2026-03-15T09:00:00.000Z'),
          updatedAt: new Date('2026-03-15T09:00:00.000Z')
        })
        .where(eq(salesOrdersTable.id, morningToday.id))
      await db
        .update(salesOrdersTable)
        .set({
          createdAt: new Date('2026-03-14T09:00:00.000Z'),
          updatedAt: new Date('2026-03-14T09:00:00.000Z')
        })
        .where(eq(salesOrdersTable.id, morningYesterday.id))
      await db
        .update(salesOrdersTable)
        .set({
          createdAt: new Date('2026-03-14T18:00:00.000Z'),
          updatedAt: new Date('2026-03-14T18:00:00.000Z')
        })
        .where(eq(salesOrdersTable.id, eveningYesterday.id))

      const dash = await asUser(ws.owner, () =>
        getRestaurantDashboard({
          restaurantId: ws.restaurant.id,
          from: new Date('2026-03-15T00:00:00.000Z'),
          to: new Date('2026-03-15T10:00:00.000Z')
        })
      )
      expectData(dash)
      expect(dash.data.financial?.revenue).toBe(100)
      // Same clock window yesterday is also $100; the evening order is excluded.
      expect(dash.data.financial?.revenueDelta).toBe(0)
    } finally {
      setSystemTime()
    }
  })

  test('outsider cannot load dashboard', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })
    const from = new Date(Date.now() - 86400000)
    const to = new Date()

    expectServerError(
      await asUser(other.owner, () =>
        getRestaurantDashboard({
          restaurantId: ws.restaurant.id,
          from,
          to
        })
      )
    )
  })

  test('rejects inverted and unbounded date ranges', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const from = new Date('2026-01-10T00:00:00.000Z')
    const to = new Date('2026-01-01T00:00:00.000Z')

    expectValidationError(
      await asUser(ws.owner, () =>
        getRestaurantDashboard({
          restaurantId: ws.restaurant.id,
          from,
          to
        })
      )
    )

    expectServerError(
      await asUser(ws.owner, () =>
        getRestaurantDashboard({
          restaurantId: ws.restaurant.id,
          from,
          to: new Date(from.getTime() + MAX_DASHBOARD_RANGE_MS + 1)
        })
      ),
      'This date range exceeds 366 days. Select a shorter range.'
    )
  })

  test('accepts 366 restaurant days when daylight saving adds an hour', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'America/New_York' }
    })

    // The restaurant range contains 366 calendar days. Its instant span is
    // 366 days and one hour because the UTC offset differs at the boundaries.
    const dash = await asUser(ws.owner, () =>
      getRestaurantDashboard({
        restaurantId: ws.restaurant.id,
        from: new Date('2020-03-09T04:00:00.000Z'),
        to: new Date('2021-03-10T05:00:00.000Z')
      })
    )

    expectData(dash)
    expect(dash.data.operational.ordersOverTime).toHaveLength(53)
  })

  test('paymentsReceived counts by receivedAt, not createdAt', async () => {
    // Payment is recorded in March but back-dated into late February (within
    // the 30-day window). The dashboard must put it in the month it was
    // received, matching the receivedAt index.
    setSystemTime(new Date('2026-03-15T12:00:00.000Z'))
    try {
      const ws = await fx.workspace({ plan: 'pro' })
      const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
      const order = await fx.seedOrder(ws.restaurant, {
        menuItem: {
          id: ops.menuItem.id,
          name: ops.menuItem.name,
          price: '100.00'
        },
        total: '100.00',
        status: 'completed'
      })

      const inv = await asUser(ws.staff, () =>
        createInvoiceFromOrdersAction({
          restaurantId: ws.restaurant.id,
          salesOrderIds: [order.id],
          customer: { customerName: 'Backdate' }
        })
      )
      expectData(inv)

      const pay = await asUser(ws.staff, () =>
        recordPaymentAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.data.id,
          method: 'cash',
          amount: '100.00',
          receivedAt: new Date('2026-02-20T12:00:00.000Z')
        })
      )
      expectData(pay)

      const february = await asUser(ws.owner, () =>
        getRestaurantDashboard({
          restaurantId: ws.restaurant.id,
          from: new Date('2026-02-01T00:00:00.000Z'),
          to: new Date('2026-03-01T00:00:00.000Z')
        })
      )
      expectData(february)
      expect(february.data.financial?.paymentsReceived).toBe(100)

      const march = await asUser(ws.owner, () =>
        getRestaurantDashboard({
          restaurantId: ws.restaurant.id,
          from: new Date('2026-03-01T00:00:00.000Z'),
          to: new Date('2026-04-01T00:00:00.000Z')
        })
      )
      expectData(march)
      expect(march.data.financial?.paymentsReceived).toBe(0)
    } finally {
      setSystemTime()
    }
  })
})

describe('reviews', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('manager can list reviews; staff cannot', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '50.00'
      },
      total: '50.00',
      status: 'completed'
    })

    await db.insert(orderReviewsTable).values({
      salesOrderId: order.id,
      restaurantId: ws.restaurant.id,
      rating: 5,
      comment: 'Great food!'
    })

    const list = await asUser(ws.owner, () =>
      getReviews({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(list)
    expect(list.data[0].some(r => r.comment === 'Great food!')).toBe(true)

    expectServerError(
      await asUser(ws.staff, () =>
        getReviews({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      )
    )
  })

  test('guest can review own completed order; not pending or others', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '55.00' })

    // Nest asUser(staff) inside asAnonymous so guest cookies stay for review.
    const orderId = await asAnonymous(async (): Promise<string> => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Reviewer',
        customerPhone: '9000000001'
      })
      expectData<NonNullable<(typeof order)['data']>>(order)
      const placedOrderId = order.data.id

      expectServerError(
        await submitOrderReviewAction({
          orderId: placedOrderId,
          rating: 5,
          comment: 'Too soon'
        }),
        'completed'
      )

      for (const status of ['preparing', 'ready', 'completed'] as const) {
        expectData(
          await asUser(ws.staff, () =>
            updateOrderStatusAction({
              orderId: placedOrderId,
              restaurantId: ws.restaurant.id,
              status
            })
          )
        )
      }

      const review = await submitOrderReviewAction({
        orderId: placedOrderId,
        rating: 5,
        comment: 'Excellent!'
      })
      expectData<NonNullable<(typeof review)['data']>>(review)
      expect(review.data.rating).toBe(5)
      expect(review.data.comment).toBe('Excellent!')

      // Upsert: same guest can update their review
      const updated = await submitOrderReviewAction({
        orderId: placedOrderId,
        rating: 4,
        comment: 'Still good'
      })
      expectData<NonNullable<(typeof updated)['data']>>(updated)
      expect(updated.data.rating).toBe(4)

      return placedOrderId
    })

    // Different guest cookie jar cannot review someone else's order
    await asAnonymous(async () => {
      expectServerError(
        await submitOrderReviewAction({
          orderId,
          rating: 1,
          comment: 'Not mine'
        }),
        'session'
      )
    })

    // Manager can see the review in the restaurant dashboard list
    const list = await asUser(ws.owner, () =>
      getReviews({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(list)
    expect(list.data[0].some(r => r.comment === 'Still good')).toBe(true)
  })
})

describe('feedback', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('member can submit feedback for their restaurant', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.staff, () =>
      createFeedbackAction({
        restaurantId: ws.restaurant.id,
        rating: 4,
        comment: 'Love the new POS flow'
      })
    )
    expectData(result)
    expect(result.data?.rating).toBe(4)
    expect(result.data?.comment).toBe('Love the new POS flow')
  })

  test('outsider cannot submit feedback for another restaurant', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(other.owner, () =>
        createFeedbackAction({
          restaurantId: ws.restaurant.id,
          rating: 1,
          comment: 'spam'
        })
      )
    )
  })

  test('rejects rating below 1 and above 5', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.staff, () =>
        createFeedbackAction({
          restaurantId: ws.restaurant.id,
          rating: 0,
          comment: 'too low'
        })
      )
    )
    expectValidationError(
      await asUser(ws.staff, () =>
        createFeedbackAction({
          restaurantId: ws.restaurant.id,
          rating: 6,
          comment: 'too high'
        })
      )
    )
  })

  test('rejects empty and overlong comments', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.staff, () =>
        createFeedbackAction({
          restaurantId: ws.restaurant.id,
          rating: 3,
          comment: ''
        })
      )
    )
    expectValidationError(
      await asUser(ws.staff, () =>
        createFeedbackAction({
          restaurantId: ws.restaurant.id,
          rating: 3,
          comment: '   '
        })
      )
    )
    expectValidationError(
      await asUser(ws.staff, () =>
        createFeedbackAction({
          restaurantId: ws.restaurant.id,
          rating: 3,
          comment: 'x'.repeat(3001)
        })
      )
    )
  })
})

describe('reviews security (auth, RBAC, outsider)', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('outsider cannot list reviews; staff cannot list reviews', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const outsider = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(outsider.owner, () =>
        getReviews({ restaurantId: ws.restaurant.id, page: 1, limit: 10 })
      )
    )
    expectServerError(
      await asUser(ws.staff, () =>
        getReviews({ restaurantId: ws.restaurant.id, page: 1, limit: 10 })
      )
    )
  })

  test('reviews list is restaurant-scoped', async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })
    const aOps = await fx.ops(a.restaurant, { menuPrice: '40.00' })
    const bOps = await fx.ops(b.restaurant, { menuPrice: '40.00' })

    const aOrder = await fx.seedOrder(a.restaurant, {
      menuItem: {
        id: aOps.menuItem.id,
        name: aOps.menuItem.name,
        price: '40.00'
      },
      total: '40.00',
      status: 'completed'
    })
    const bOrder = await fx.seedOrder(b.restaurant, {
      menuItem: {
        id: bOps.menuItem.id,
        name: bOps.menuItem.name,
        price: '40.00'
      },
      total: '40.00',
      status: 'completed'
    })

    await db.insert(orderReviewsTable).values([
      {
        salesOrderId: aOrder.id,
        restaurantId: a.restaurant.id,
        rating: 5,
        comment: 'Only on A'
      },
      {
        salesOrderId: bOrder.id,
        restaurantId: b.restaurant.id,
        rating: 2,
        comment: 'Only on B'
      }
    ])

    const listA = await asUser(a.owner, () =>
      getReviews({ restaurantId: a.restaurant.id, page: 1, limit: 20 })
    )
    expectData(listA)
    expect(listA.data[0].some(r => r.comment === 'Only on A')).toBe(true)
    expect(listA.data[0].some(r => r.comment === 'Only on B')).toBe(false)
    expect(listA.data[1]).toBe(1)

    const listB = await asUser(b.owner, () =>
      getReviews({ restaurantId: b.restaurant.id, page: 1, limit: 20 })
    )
    expectData(listB)
    expect(listB.data[0].some(r => r.comment === 'Only on B')).toBe(true)
    expect(listB.data[0].some(r => r.comment === 'Only on A')).toBe(false)
  })

  test('rating filter returns only matching reviews', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '30.00' })

    const five = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '30.00'
      },
      total: '30.00',
      status: 'completed'
    })
    const two = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '30.00'
      },
      total: '30.00',
      status: 'completed'
    })

    await db.insert(orderReviewsTable).values([
      {
        salesOrderId: five.id,
        restaurantId: ws.restaurant.id,
        rating: 5,
        comment: 'Five stars'
      },
      {
        salesOrderId: two.id,
        restaurantId: ws.restaurant.id,
        rating: 2,
        comment: 'Two stars'
      }
    ])

    const filtered = await asUser(ws.owner, () =>
      getReviews({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20,
        filters: { rating: ['5'] }
      })
    )
    expectData(filtered)
    expect(filtered.data[0]).toHaveLength(1)
    expect(filtered.data[0][0]?.comment).toBe('Five stars')
    expect(filtered.data[1]).toBe(1)

    const multi = await asUser(ws.owner, () =>
      getReviews({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20,
        filters: { rating: ['2', '5'] }
      })
    )
    expectData(multi)
    expect(multi.data[0]).toHaveLength(2)
    expect(multi.data[1]).toBe(2)
  })

  test('reviews search matches the comment', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '30.00' })

    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '30.00'
      },
      total: '30.00',
      status: 'completed'
    })

    await db.insert(orderReviewsTable).values({
      salesOrderId: order.id,
      restaurantId: ws.restaurant.id,
      rating: 5,
      comment: 'Crispy dosa, will return'
    })

    const list = await asUser(ws.owner, () =>
      getReviews({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20,
        search: 'dosa'
      })
    )
    expectData(list)
    expect(list.data[0]).toHaveLength(1)
    expect(list.data[0][0]?.comment).toMatch(/dosa/)
  })

  test('anonymous cannot load dashboard or submit feedback', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const from = new Date(Date.now() - 86400000)
    const to = new Date()

    expectServerError(
      await asAnonymous(() =>
        getRestaurantDashboard({
          restaurantId: ws.restaurant.id,
          from,
          to
        })
      ),
      'Unauthorized'
    )
    expectServerError(
      await asAnonymous(() =>
        createFeedbackAction({
          restaurantId: ws.restaurant.id,
          rating: 3,
          comment: 'anon'
        })
      ),
      'Unauthorized'
    )
  })
})

describe('dashboard timezone', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  /** Seeds one completed order and back-dates it to `createdAt`. */
  const seedOrderAt = async (
    restaurant: Awaited<ReturnType<Fixtures['workspace']>>['restaurant'],
    menuItem: { id: string; name: string; price: string },
    createdAt: Date
  ) => {
    const order = await fx.seedOrder(restaurant, {
      menuItem,
      total: menuItem.price,
      status: 'completed'
    })
    await db
      .update(salesOrdersTable)
      .set({ createdAt })
      .where(eq(salesOrdersTable.id, order.id))
  }

  // 20:00 UTC on 10 January is 01:30 on 11 January in Kolkata. A restaurant in
  // IST must see this order on the 11th; bucketing it in UTC puts a late dinner
  // on the wrong day.
  const LATE_DINNER = new Date('2026-01-10T20:00:00.000Z')
  const FROM = new Date('2026-01-05T00:00:00.000Z')
  const TO = new Date('2026-01-20T00:00:00.000Z')

  const seriesValue = (
    series: Array<{ date: string; value: number }>,
    date: string
  ) => series.find(point => point.date === date)?.value ?? null

  test('orders bucket on the restaurant local day', async () => {
    const ist = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'Asia/Kolkata' }
    })
    const istOps = await fx.ops(ist.restaurant, { menuPrice: '100.00' })
    await seedOrderAt(
      ist.restaurant,
      { id: istOps.menuItem.id, name: istOps.menuItem.name, price: '100.00' },
      LATE_DINNER
    )

    const utc = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'UTC' }
    })
    const utcOps = await fx.ops(utc.restaurant, { menuPrice: '100.00' })
    await seedOrderAt(
      utc.restaurant,
      { id: utcOps.menuItem.id, name: utcOps.menuItem.name, price: '100.00' },
      LATE_DINNER
    )

    const istDash = await asUser(ist.owner, () =>
      getRestaurantDashboard({
        restaurantId: ist.restaurant.id,
        from: FROM,
        to: TO
      })
    )
    expectData(istDash)
    expect(
      seriesValue(istDash.data.operational.ordersOverTime, '2026-01-11')
    ).toBe(1)
    expect(
      seriesValue(istDash.data.operational.ordersOverTime, '2026-01-10')
    ).toBe(0)

    const utcDash = await asUser(utc.owner, () =>
      getRestaurantDashboard({
        restaurantId: utc.restaurant.id,
        from: FROM,
        to: TO
      })
    )
    expectData(utcDash)
    expect(
      seriesValue(utcDash.data.operational.ordersOverTime, '2026-01-10')
    ).toBe(1)
    expect(
      seriesValue(utcDash.data.operational.ordersOverTime, '2026-01-11')
    ).toBe(0)
  })

  test('the series is never silently all zero', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'Asia/Kolkata' }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })

    // 00:30 on 12 January in Kolkata: the last local day of the window, and one
    // the UTC calendar does not contain at all. Generating the keys in the
    // wrong zone leaves this row without a matching bucket.
    await seedOrderAt(
      ws.restaurant,
      { id: ops.menuItem.id, name: ops.menuItem.name, price: '100.00' },
      new Date('2026-01-11T19:00:00.000Z')
    )

    const dash = await asUser(ws.owner, () =>
      getRestaurantDashboard({
        restaurantId: ws.restaurant.id,
        from: new Date('2026-01-10T20:00:00.000Z'),
        to: new Date('2026-01-11T20:00:00.000Z')
      })
    )
    expectData(dash)

    // Generated keys and SQL bucket labels come from two different code paths.
    // If they ever stop agreeing, zeroFill drops every row on the floor and the
    // chart renders flat with no error, so assert the totals match.
    const charted = dash.data.operational.ordersOverTime.reduce(
      (sum, point) => sum + point.value,
      0
    )
    expect(charted).toBe(1)
    expect(
      dash.data.financial?.revenueOverTime.reduce((s, p) => s + p.value, 0)
    ).toBe(100)
  })

  test('peak hours use the restaurant local clock', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'Asia/Kolkata' }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    await seedOrderAt(
      ws.restaurant,
      { id: ops.menuItem.id, name: ops.menuItem.name, price: '100.00' },
      LATE_DINNER
    )

    const dash = await asUser(ws.owner, () =>
      getRestaurantDashboard({
        restaurantId: ws.restaurant.id,
        from: FROM,
        to: TO
      })
    )
    expectData(dash)

    const busiest = dash.data.operational.peakHours.filter(h => h.orders > 0)
    expect(busiest).toEqual([{ hour: 1, orders: 1 }])
  })

  test('today rolls over at the restaurant local midnight', async () => {
    // Two zones 26 hours apart, so at least one of them disagrees with the
    // server clock whatever timezone the tests happen to run in.
    for (const timezone of ['Pacific/Kiritimati', 'Etc/GMT+12']) {
      const ws = await fx.workspace({ plan: 'pro', restaurant: { timezone } })
      const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
      const menuItem = {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      }

      const localMidnight = startOfDayInTimeZone(new Date(), timezone)
      await seedOrderAt(ws.restaurant, menuItem, localMidnight)
      await seedOrderAt(
        ws.restaurant,
        menuItem,
        new Date(localMidnight.getTime() - 1)
      )

      const dash = await asUser(ws.owner, () =>
        getRestaurantDashboard({
          restaurantId: ws.restaurant.id,
          from: new Date(Date.now() - 7 * 86400000),
          to: new Date(Date.now() + 86400000)
        })
      )
      expectData(dash)
      expect(dash.data.operational.todayOrders).toBe(1)
    }
  })

  test('an unusable stored timezone falls back to UTC instead of failing', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await db
      .update(restaurantsTable)
      .set({ timezone: "UTC'; drop table sales_orders; --" })
      .where(eq(restaurantsTable.id, ws.restaurant.id))

    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    await seedOrderAt(
      ws.restaurant,
      { id: ops.menuItem.id, name: ops.menuItem.name, price: '100.00' },
      LATE_DINNER
    )

    const dash = await asUser(ws.owner, () =>
      getRestaurantDashboard({
        restaurantId: ws.restaurant.id,
        from: FROM,
        to: TO
      })
    )
    expectData(dash)
    expect(
      seriesValue(dash.data.operational.ordersOverTime, '2026-01-10')
    ).toBe(1)
  })

  test('the ambiguous hour of a fall-back day buckets on that day', async () => {
    // New York rewinds 02:00 to 01:00 on 1 November, so 01:30 happens twice.
    // Both occurrences belong to the 1st, as does the late evening.
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'America/New_York' }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const menuItem = {
      id: ops.menuItem.id,
      name: ops.menuItem.name,
      price: '100.00'
    }

    for (const instant of [
      '2026-11-01T05:30:00.000Z', // 01:30 EDT, the first pass
      '2026-11-01T06:30:00.000Z', // 01:30 EST, the repeat
      '2026-11-02T04:30:00.000Z' // 23:30 EST, still the 1st
    ]) {
      await seedOrderAt(ws.restaurant, menuItem, new Date(instant))
    }
    // 00:00 on the 2nd, the first order of the next local day.
    await seedOrderAt(
      ws.restaurant,
      menuItem,
      new Date('2026-11-02T05:00:00.000Z')
    )

    const dash = await asUser(ws.owner, () =>
      getRestaurantDashboard({
        restaurantId: ws.restaurant.id,
        from: new Date('2026-10-30T00:00:00.000Z'),
        to: new Date('2026-11-04T00:00:00.000Z')
      })
    )
    expectData(dash)

    const series = dash.data.operational.ordersOverTime
    expect(seriesValue(series, '2026-11-01')).toBe(3)
    expect(seriesValue(series, '2026-11-02')).toBe(1)
    // Nothing was stranded: the generated keys and the SQL labels agree.
    expect(series.reduce((sum, point) => sum + point.value, 0)).toBe(4)
  })

  test('a day whose midnight never happens still bounds its orders', async () => {
    // Havana jumps 00:00 to 01:00 on 8 March, so that day begins at 01:00.
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'America/Havana' }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const menuItem = {
      id: ops.menuItem.id,
      name: ops.menuItem.name,
      price: '100.00'
    }

    // 23:30 on 7 March, the last half hour before the clocks jump.
    await seedOrderAt(
      ws.restaurant,
      menuItem,
      new Date('2026-03-08T04:30:00.000Z')
    )
    // 01:30 on 8 March, the first half hour that exists on that day.
    await seedOrderAt(
      ws.restaurant,
      menuItem,
      new Date('2026-03-08T05:30:00.000Z')
    )

    const dash = await asUser(ws.owner, () =>
      getRestaurantDashboard({
        restaurantId: ws.restaurant.id,
        from: new Date('2026-03-06T00:00:00.000Z'),
        to: new Date('2026-03-10T00:00:00.000Z')
      })
    )
    expectData(dash)

    const series = dash.data.operational.ordersOverTime
    expect(seriesValue(series, '2026-03-07')).toBe(1)
    expect(seriesValue(series, '2026-03-08')).toBe(1)
  })

  test('a range includes the first hour after a midnight offset change', async () => {
    const timeZone = 'America/Godthab'
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: timeZone }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const firstHour = new Date('2026-03-29T01:30:00.000Z')

    await seedOrderAt(
      ws.restaurant,
      { id: ops.menuItem.id, name: ops.menuItem.name, price: '100.00' },
      firstHour
    )

    const dash = await asUser(ws.owner, () =>
      getRestaurantDashboard({
        restaurantId: ws.restaurant.id,
        from: startOfDayInTimeZone(firstHour, timeZone),
        to: endOfDayInTimeZone(firstHour, timeZone)
      })
    )
    expectData(dash)
    expect(
      seriesValue(dash.data.operational.ordersOverTime, '2026-03-29')
    ).toBe(1)
  })

  test('peak hours read the local clock across a transition', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'America/New_York' }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const menuItem = {
      id: ops.menuItem.id,
      name: ops.menuItem.name,
      price: '100.00'
    }

    // 20:00 local either side of the spring-forward, an hour apart in UTC.
    await seedOrderAt(
      ws.restaurant,
      menuItem,
      new Date('2026-03-07T01:00:00.000Z')
    )
    await seedOrderAt(
      ws.restaurant,
      menuItem,
      new Date('2026-03-09T00:00:00.000Z')
    )

    const dash = await asUser(ws.owner, () =>
      getRestaurantDashboard({
        restaurantId: ws.restaurant.id,
        from: new Date('2026-03-05T00:00:00.000Z'),
        to: new Date('2026-03-10T00:00:00.000Z')
      })
    )
    expectData(dash)

    const busiest = dash.data.operational.peakHours.filter(h => h.orders > 0)
    expect(busiest).toEqual([{ hour: 20, orders: 2 }])
  })
})

describe('feedback access control', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('platform admin without membership cannot submit restaurant feedback', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const admin = await fx.platformUser('admin')

    expectServerError(
      await asUser(admin, () =>
        createFeedbackAction({
          restaurantId: ws.restaurant.id,
          rating: 5,
          comment: 'platform peek'
        })
      )
    )
  })

  test('anonymous cannot submit feedback', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asAnonymous(() =>
        createFeedbackAction({
          restaurantId: ws.restaurant.id,
          rating: 3,
          comment: 'guest noise'
        })
      ),
      'Unauthorized'
    )
  })
})
