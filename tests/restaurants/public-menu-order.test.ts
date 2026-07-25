import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { getOrderByIdAction } from '~/app/(app)/actions/orders'
import { upsertTaxClassAction } from '~/app/(app)/actions/tax-classes'
import {
  addToCart,
  getCartItems,
  removeCartItem,
  updateCartItemQuantity
} from '~/app/(menu)/actions/cart'
import {
  createOrderAction,
  getRecentGuestOrdersAction
} from '~/app/(menu)/actions/order'
import { db } from '~/db'
import { menuItemsTable, restaurantTableSessionsTable } from '~/db/schema'
import {
  asAnonymous,
  asUser,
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

  test('successful checkout clears cart in the same transaction', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '80.00' })

    await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        customerName: 'Clear Cart',
        customerPhone: '9876543210'
      })
      expectData(order)

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
      expectData(cart)
      expect(cart.data).toEqual([])
    })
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

  test('cannot add inactive menu item; mid-cart unavailability blocks checkout', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1
      })

      await db
        .update(menuItemsTable)
        .set({ isAvailable: false })
        .where(eq(menuItemsTable.id, ops.menuItem.id))

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
      expectData(cart)
      expect(cart.data!.some(i => i.error)).toBe(true)

      expectServerError(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableId: ops.table.id,
          customerName: 'Stale Cart',
          customerPhone: '9876543210'
        }),
        'unavailable'
      )
    })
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

  test('update and remove cart item quantities', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      // Same item without add-ons merges quantity in the cart transaction
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 2
      })

      let cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
      expectData(cart)
      expect(cart.data).toHaveLength(1)
      expect(cart.data![0]!.quantity).toBe(3)
      const cartItemId = cart.data![0]!.id

      const updated = await updateCartItemQuantity({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        cartItemId,
        quantity: 1
      })
      expect(updated?.data).toBe(true)

      cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
      expectData(cart)
      expect(cart.data![0]!.quantity).toBe(1)

      const removed = await removeCartItem({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        cartItemId
      })
      expect(removed?.data).toBe(true)

      cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
      expectData(cart)
      expect(cart.data).toEqual([])
    })
  })

  test('guest reuses existing open table session started by staff', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '45.00' })
    // ops already opens a staff session on the table
    const openSessionId = ops.session.id

    const order = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        customerName: 'Join Session',
        customerPhone: '9876543210'
      })
    })
    expectData(order)

    const detail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.data.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)
    expect(detail.data.sessionId).toBe(openSessionId)

    // Still only one active session for the table
    const openSessions = await db.query.restaurantTableSessionsTable.findMany({
      where: eq(restaurantTableSessionsTable.tableId, ops.table.id)
    })
    const active = openSessions.filter(s => s.endedAt === null)
    expect(active).toHaveLength(1)
    expect(active[0]!.id).toBe(openSessionId)
  })

  test('taxable guest order snapshots tax rates onto order lines', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })

    const taxClass = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'GST 5%',
        isDefault: true,
        includedInPrice: false,
        rates: [
          { name: 'CGST', rate: 2.5 },
          { name: 'SGST', rate: 2.5 }
        ]
      })
    )
    expectData(taxClass)

    await db
      .update(menuItemsTable)
      .set({ isTaxable: true, taxClassId: taxClass.data.id })
      .where(eq(menuItemsTable.id, ops.menuItem.id))

    const order = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        customerName: 'Taxed Guest',
        customerPhone: '9876543210'
      })
    })
    expectData(order)

    const detail = await asUser(ws.staff, () =>
      getOrderByIdAction({
        orderId: order.data.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)
    expect(Number(detail.data.totalTax)).toBeGreaterThan(0)
    expect(Number(detail.data.total)).toBe(105)
    expect(detail.data.items[0]!.taxRates.length).toBe(2)
    expect(detail.data.items[0]!.taxRates.map(r => r.name).sort()).toEqual([
      'CGST',
      'SGST'
    ])
  })

  test('getRecentGuestOrders only returns orders for this guest session', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '25.00' })

    const mine = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        customerName: 'Mine',
        customerPhone: '9111111111'
      })
      expectData(order)

      const recent = await getRecentGuestOrdersAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
      expectData(recent)
      expect(recent.data.some(o => o.id === order.data.id)).toBe(true)
      return order.data.id
    })

    // Different guest cookie jar should not see the other guest's orders
    await asAnonymous(async () => {
      const recent = await getRecentGuestOrdersAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
      expectData(recent)
      expect(recent.data.some(o => o.id === mine)).toBe(false)
    })
  })

  test('menu item from another restaurant cannot be added to cart', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const other = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)
    const otherOps = await fx.ops(other.restaurant)

    const result = await asAnonymous(() =>
      addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: otherOps.menuItem.id,
        quantity: 1
      })
    )
    expect(result?.data ?? null).toBeNull()
  })
})
