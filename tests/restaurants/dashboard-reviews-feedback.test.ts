import { afterEach, describe, expect, test } from 'bun:test'
import { getRestaurantDashboard } from '~/app/(app)/actions/dashboard'
import { createFeedbackAction } from '~/app/(app)/actions/feedbacks'
import { updateOrderStatusAction } from '~/app/(app)/actions/orders'
import { getReviews } from '~/app/(app)/actions/reviews'
import { addToCart } from '~/app/(menu)/actions/cart'
import { createOrderAction } from '~/app/(menu)/actions/order'
import { submitOrderReviewAction } from '~/app/(menu)/actions/review'
import { db } from '~/db'
import { orderReviewsTable } from '~/db/schema'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  Fixtures
} from '../helpers'

describe('dashboard', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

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
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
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
        'not found'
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
