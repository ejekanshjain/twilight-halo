import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { closeTableSessionWithInvoiceAction } from '~/app/(app)/actions/invoices'
import { getOrderByIdAction } from '~/app/(app)/actions/orders'
import { upsertTaxClassAction } from '~/app/(app)/actions/tax-classes'
import {
  addToCart,
  getCartItems,
  removeCartItem,
  updateCartItemQuantity
} from '~/app/(menu)/actions/cart'
import { getCartItemsHelper, handleCartSession } from '~/app/(menu)/actions/lib'
import {
  createOrderAction,
  getRecentGuestOrdersAction
} from '~/app/(menu)/actions/order'
import { db } from '~/db'
import {
  cartItemsTable,
  guestSessionsTable,
  menuItemsTable,
  restaurantTableSessionsTable,
  salesOrdersTable
} from '~/db/schema'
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
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 2
      })
      expect(added?.serverError).toBeUndefined()
      expect(added?.data).toBeTruthy()

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data!.length).toBeGreaterThanOrEqual(1)
      expect(cart.data!.some(i => i.itemId === ops.menuItem.id)).toBe(true)

      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Guest Diner',
        customerPhone: '9876543210',
        customerEmail: 'guest@example.com'
      })
    })

    expectData(order)
    expect(order.data.orderNumber).toBeTruthy()
    expect(order.data.id).toBeTruthy()

    const detail = await asUser(ws.owner, () =>
      getOrderByIdAction({
        orderId: order.data.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)
    expect(detail.data.source).toBe('qr')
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
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Clear Cart',
        customerPhone: '9876543210'
      })
      expectData(order)

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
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
        tableCode: ops.table.code
      })
      expect(cart?.data ?? null).toBeNull()

      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Guest',
        customerPhone: '9876543210'
      })
      expectServerError(order)
    })
  })

  test('guest cannot place order when the plan drops ordering', async () => {
    // Downgrade leaves the restaurant flag on, so the plan flag is the only gate.
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)
    await fx.updatePlan(ws.plan.id, { enableOrdering: false })

    await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })

      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Guest',
        customerPhone: '9876543210'
      })
      expectServerError(order, 'disabled')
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
        tableCode: ops.table.code,
        itemId: 'menu_item_not_real',
        quantity: 1
      })
    )
    expect(result?.data ?? null).toBeNull()
  })

  test('a sold-out cart line is removed and does not place an empty order', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })

      await db
        .update(menuItemsTable)
        .set({ isAvailable: false })
        .where(eq(menuItemsTable.id, ops.menuItem.id))

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data!.some(i => i.error)).toBe(true)

      expectServerError(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          customerName: 'Stale Cart',
          customerPhone: '9876543210'
        }),
        'empty'
      )

      const after = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(after)
      expect(after.data).toEqual([])
    })

    const orders = await db
      .select({ id: salesOrdersTable.id })
      .from(salesOrdersTable)
      .where(eq(salesOrdersTable.restaurantId, ws.restaurant.id))
    expect(orders).toHaveLength(0)
  })

  test('checkout places the remaining items and drops a sold-out line', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, {
      itemName: 'Garlic Bread',
      menuPrice: '80.00'
    })
    const [side] = await db
      .insert(menuItemsTable)
      .values({
        restaurantId: ws.restaurant.id,
        categoryId: ops.category.id,
        name: 'Herb Rice',
        status: 'active',
        type: 'veg',
        price: '40.00',
        isAvailable: true,
        isTaxable: false,
        sortOrder: 1
      })
      .returning()
    if (!side) throw new Error('Failed to create menu item')

    const order = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: side.id,
        quantity: 2
      })

      await db
        .update(menuItemsTable)
        .set({ isAvailable: false })
        .where(eq(menuItemsTable.id, ops.menuItem.id))

      const placed = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Partial Cart',
        customerPhone: '9876543210'
      })
      expectData(placed)

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data).toEqual([])

      return placed
    })

    const detail = await asUser(ws.owner, () =>
      getOrderByIdAction({
        orderId: order.data.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(detail)
    expect(detail.data.items.map(item => item.menuItemId)).toEqual([side.id])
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
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'First',
        customerPhone: '9876543210'
      })
    })
    expectData(first)

    const second = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Second',
        customerPhone: '9876543211'
      })
    })
    expectServerError(second, 'monthly limit')
  })

  test('empty cart cannot checkout', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    // No cart cookie yet: checkout must not mint one just to fail.
    const missing = await asAnonymous(() =>
      createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Empty',
        customerPhone: '9876543210'
      })
    )
    expectServerError(missing, 'cart expired')

    // Cart exists but has no lines after remove.
    const order = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      await removeCartItem({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        cartItemId: cart.data![0]!.id
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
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
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: 'doesnotexist',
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
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      // Same item without add-ons merges quantity in the cart transaction
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 2
      })

      let cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data).toHaveLength(1)
      expect(cart.data![0]!.quantity).toBe(3)
      const cartItemId = cart.data![0]!.id

      const updated = await updateCartItemQuantity({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        cartItemId,
        quantity: 1
      })
      expect(updated?.data).toBe(true)

      cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data![0]!.quantity).toBe(1)

      const removed = await removeCartItem({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        cartItemId
      })
      expect(removed?.data).toBe(true)

      cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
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
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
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
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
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
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Mine',
        customerPhone: '9111111111'
      })
      expectData(order)

      const recent = await getRecentGuestOrdersAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(recent)
      expect(recent.data.some(o => o.id === order.data.id)).toBe(true)
      return order.data.id
    })

    // Different guest cookie jar should not see the other guest's orders
    await asAnonymous(async () => {
      const recent = await getRecentGuestOrdersAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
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
        tableCode: ops.table.code,
        itemId: otherOps.menuItem.id,
        quantity: 1
      })
    )
    expect(result?.data ?? null).toBeNull()
  })

  test('forged cart cookie for another restaurant is rejected, not reused', async () => {
    const a = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const b = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const opsA = await fx.ops(a.restaurant, { menuPrice: '999.00' })
    const opsB = await fx.ops(b.restaurant, { menuPrice: '10.00' })

    // Guest fills a cart at restaurant A and we capture the raw cart cookie
    // value an attacker could copy onto a request for restaurant B.
    const stolenCartId = await asAnonymous(async () => {
      await addToCart({
        restaurantId: a.restaurant.id,
        tableCode: opsA.table.code,
        itemId: opsA.menuItem.id,
        quantity: 1
      })
      const jar = await cookies()
      return jar.get(`cart_session_id_${a.restaurant.id}_${opsA.table.code}`)!
        .value
    })

    await asAnonymous(async () => {
      const jar = await cookies()
      jar.set(
        `cart_session_id_${b.restaurant.id}_${opsB.table.code}`,
        stolenCartId
      )

      // The forged cookie must not resolve to restaurant A's cart/items.
      // Read path discards it without minting a replacement cart.
      const cart = await getCartItems({
        restaurantId: b.restaurant.id,
        tableCode: opsB.table.code
      })
      expect(cart?.data ?? null).toBeNull()

      // Checking out from B must only ever charge for B's own items.
      await addToCart({
        restaurantId: b.restaurant.id,
        tableCode: opsB.table.code,
        itemId: opsB.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: b.restaurant.id,
        tableCode: opsB.table.code,
        customerName: 'Forged Cookie',
        customerPhone: '9876543210'
      })
      expectData(order)

      const detail = await asUser(b.staff, () =>
        getOrderByIdAction({
          orderId: order.data.id,
          restaurantId: b.restaurant.id
        })
      )
      expectData(detail)
      expect(Number(detail.data.total)).toBe(10)
      expect(detail.data.items).toHaveLength(1)
      expect(detail.data.items[0]!.menuItemId).toBe(opsB.menuItem.id)
    })
  })

  test('getCartItemsHelper drops cart items whose menu item belongs to another restaurant', async () => {
    const a = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const b = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const opsA = await fx.ops(a.restaurant)
    const opsB = await fx.ops(b.restaurant)

    const cartId = await asAnonymous(
      async () =>
        (
          await handleCartSession({
            restaurantId: b.restaurant.id,
            tableCode: opsB.table.code,
            create: true
          })
        )?.id
    )
    expect(cartId).toBeTruthy()

    // Simulate a corrupted/legacy row: a cart owned by restaurant B holding
    // a line item for restaurant A's menu item.
    await db.insert(cartItemsTable).values({
      cartId: cartId!,
      menuItemId: opsA.menuItem.id,
      quantity: 1
    })

    const items = await getCartItemsHelper(cartId!, b.restaurant.id)
    expect(items).toEqual([])
  })

  test('checkout charges the current menu price, not a client-supplied amount', async () => {
    // Cart lines store only menuItemId + quantity. If a guest tampers with the
    // client or a price changes mid-session, the server must re-read the menu.
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })

    const order = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 2
      })

      await db
        .update(menuItemsTable)
        .set({ price: '50.00' })
        .where(eq(menuItemsTable.id, ops.menuItem.id))

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data![0]!.price).toBe('50.00')
      expect(cart.data![0]!.error).toBe(false)

      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Price Integrity',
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
    expect(Number(detail.data.total)).toBe(100)
    expect(Number(detail.data.items[0]!.unitPrice)).toBe(50)
    expect(detail.data.items[0]!.quantity).toBe(2)
  })

  test('guest checkout after a session close opens a new session instead of attaching to the closed one', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '35.00' })

    const closed = await asUser(ws.staff, () =>
      closeTableSessionWithInvoiceAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id
      })
    )
    expectData(closed)
    expect(closed.data.session.endedAt).toBeTruthy()

    const order = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'After Close',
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
    expect(detail.data.sessionId).toBeTruthy()
    expect(detail.data.sessionId).not.toBe(ops.session.id)

    const closedRow = await db.query.restaurantTableSessionsTable.findFirst({
      where: eq(restaurantTableSessionsTable.id, ops.session.id)
    })
    expect(closedRow?.endedAt).toBeTruthy()
  })

  test('checkout persists customer notes and creates a table session when none is open', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '35.00' })

    // Close the staff-opened session so checkout must mint a guest session.
    await db
      .update(restaurantTableSessionsTable)
      .set({ endedAt: new Date() })
      .where(eq(restaurantTableSessionsTable.id, ops.session.id))

    const order = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Notes Guest',
        customerPhone: '9876543210',
        customerEmail: 'notes@example.com',
        customerNotes: 'No onions, please'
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
    expect(detail.data.customerNotes).toBe('No onions, please')
    expect(detail.data.customerName).toBe('Notes Guest')
    expect(detail.data.customerPhone).toBe('9876543210')
    expect(detail.data.customerEmail).toBe('notes@example.com')
    expect(detail.data.sessionId).toBeTruthy()
    expect(detail.data.sessionId).not.toBe(ops.session.id)

    const openSessions = await db.query.restaurantTableSessionsTable.findMany({
      where: eq(restaurantTableSessionsTable.tableId, ops.table.id)
    })
    const active = openSessions.filter(s => s.endedAt === null)
    expect(active).toHaveLength(1)
    expect(active[0]!.id).toBe(detail.data.sessionId)
    expect(active[0]!.customerName).toBe('Notes Guest')
  })

  test('cannot add a draft or archived menu item to the cart', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const draft = await fx.ops(ws.restaurant, { itemName: 'Draft Only' })
    const archived = await fx.ops(ws.restaurant, { itemName: 'Archived Only' })

    await db
      .update(menuItemsTable)
      .set({ status: 'draft' })
      .where(eq(menuItemsTable.id, draft.menuItem.id))
    await db
      .update(menuItemsTable)
      .set({ status: 'archived' })
      .where(eq(menuItemsTable.id, archived.menuItem.id))

    await asAnonymous(async () => {
      expect(
        (
          await addToCart({
            restaurantId: ws.restaurant.id,
            tableCode: draft.table.code,
            itemId: draft.menuItem.id,
            quantity: 1
          })
        )?.data ?? null
      ).toBeNull()

      expect(
        (
          await addToCart({
            restaurantId: ws.restaurant.id,
            tableCode: archived.table.code,
            itemId: archived.menuItem.id,
            quantity: 1
          })
        )?.data ?? null
      ).toBeNull()
    })
  })

  test('checkout requires the fields the restaurant asks for and drops the ones it turned off', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: {
        enableOrdering: true,
        guestPhoneMode: 'off',
        guestEmailMode: 'required'
      }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '40.00' })

    const order = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      expectServerError(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          customerName: 'Email Guest',
          customerPhone: '9876543210'
        }),
        'Enter your email address'
      )
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Email Guest',
        customerPhone: '9876543210',
        customerEmail: 'email.guest@example.com'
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
    expect(detail.data.customerEmail).toBe('email.guest@example.com')
    expect(detail.data.customerPhone).toBeNull()
  })

  test('blank optional fields are stored as no value', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '40.00' })

    const order = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Blank Guest',
        customerPhone: '9876543210',
        customerEmail: '',
        customerNotes: ''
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
    expect(detail.data.customerEmail).toBeNull()
    expect(detail.data.customerNotes).toBeNull()
  })

  test('a field one restaurant turned off keeps what the guest gave another', async () => {
    const a = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const b = await fx.workspace({
      plan: 'pro',
      restaurant: {
        enableOrdering: true,
        guestPhoneMode: 'off',
        guestEmailMode: 'required'
      }
    })
    const opsA = await fx.ops(a.restaurant, { menuPrice: '40.00' })
    const opsB = await fx.ops(b.restaurant, { menuPrice: '40.00' })

    const orderB = await asAnonymous(async () => {
      await addToCart({
        restaurantId: a.restaurant.id,
        tableCode: opsA.table.code,
        itemId: opsA.menuItem.id,
        quantity: 1
      })
      expectData(
        await createOrderAction({
          restaurantId: a.restaurant.id,
          tableCode: opsA.table.code,
          customerName: 'Two Stops',
          customerPhone: '9876543210'
        })
      )

      await addToCart({
        restaurantId: b.restaurant.id,
        tableCode: opsB.table.code,
        itemId: opsB.menuItem.id,
        quantity: 1
      })
      return createOrderAction({
        restaurantId: b.restaurant.id,
        tableCode: opsB.table.code,
        customerName: 'Two Stops',
        customerEmail: 'two.stops@example.com'
      })
    })
    expectData(orderB)

    const [row] = await db
      .select({ guestSessionId: salesOrdersTable.guestSessionId })
      .from(salesOrdersTable)
      .where(eq(salesOrdersTable.id, orderB.data.id))
    const guest = await db.query.guestSessionsTable.findFirst({
      where: eq(guestSessionsTable.id, row!.guestSessionId!)
    })
    expect(guest?.phone).toBe('9876543210')
    expect(guest?.email).toBe('two.stops@example.com')
  })
})
