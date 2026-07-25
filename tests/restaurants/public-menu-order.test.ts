import { afterEach, describe, expect, test } from 'bun:test'
import { addToCart, getCartItems } from '~/app/(menu)/actions/cart'
import { createOrderAction } from '~/app/(menu)/actions/order'
import {
  asAnonymous,
  expectData,
  expectServerError,
  Fixtures
} from '../helpers'

describe('public menu ordering (guest checkout)', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('guest can add to cart and place order when ordering enabled', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '120.00' })

    // One asAnonymous so cart cookies persist across steps
    const order = await asAnonymous(async () => {
      const added = await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 2
      })
      expect(added?.serverError).toBeUndefined()
      expect(added?.data).toBeTruthy()

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
      expectData(cart)
      expect(cart.data!.length).toBeGreaterThanOrEqual(1)
      expect(cart.data!.some(i => i.itemId === ops.menuItem.id)).toBe(true)

      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        customerName: 'Guest Diner',
        customerPhone: '9876543210',
        customerEmail: 'guest@example.com'
      })
    })

    expectData(order)
    expect(order.data.orderNumber).toBeTruthy()
    expect(order.data.id).toBeTruthy()
  })

  test('guest cannot place order when restaurant ordering is disabled', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: false }
    })
    const ops = await fx.ops(ws.restaurant)

    await asAnonymous(async () => {
      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
      expect(cart?.data ?? null).toBeNull()

      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        customerName: 'Guest',
        customerPhone: '9876543210'
      })
      expectServerError(order)
    })
  })

  test('guest cannot add unavailable menu item to cart', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    const result = await asAnonymous(() =>
      addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: 'menu_item_not_real',
        quantity: 1
      })
    )
    expect(result?.data ?? null).toBeNull()
  })

  test('monthly order quota blocks guest checkout', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    await fx.updatePlan(ws.plan.id, { maxOrdersPerMonth: 1 })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '10.00' })

    const first = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        customerName: 'First',
        customerPhone: '9876543210'
      })
    })
    expectData(first)

    const second = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        customerName: 'Second',
        customerPhone: '9876543211'
      })
    })
    expectServerError(second, 'monthly order')
  })

  test('empty cart cannot checkout', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    const order = await asAnonymous(async () => {
      await getCartItems({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        customerName: 'Empty',
        customerPhone: '9876543210'
      })
    })
    expectServerError(order, 'empty')
  })

  test('invalid table id fails checkout', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    const order = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableId: 'restaurant_table_doesnotexist',
        customerName: 'Lost',
        customerPhone: '9876543210'
      })
    })
    expectServerError(order)
  })
})
