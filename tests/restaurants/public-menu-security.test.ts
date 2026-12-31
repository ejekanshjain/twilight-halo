import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { getLiveSessionAction } from '~/app/(app)/actions/live-sessions'
import {
  getOrderByIdAction,
  getOrdersAction,
  updateOrderStatusAction
} from '~/app/(app)/actions/orders'
import { regenerateTableCodeAction } from '~/app/(app)/actions/tables'
import {
  addToCart,
  getCartItems,
  removeCartItem,
  updateCartItemQuantity
} from '~/app/(menu)/actions/cart'
import { getGuestInfo } from '~/app/(menu)/actions/guest'
import { getMenuItemsCached } from '~/app/(menu)/actions/menu-items'
import {
  createOrderAction,
  getRecentGuestOrdersAction
} from '~/app/(menu)/actions/order'
import { getRestaurantBySlugCached } from '~/app/(menu)/actions/restaurant'
import { submitOrderReviewAction } from '~/app/(menu)/actions/review'
import { getTableCached } from '~/app/(menu)/actions/table'
import { db } from '~/db'
import {
  cartItemsTable,
  guestSessionsTable,
  menuItemsTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  salesOrdersTable
} from '~/db/schema'
import {
  CART_SESSION_COOKIE_NAME,
  GUEST_SESSION_COOKIE_NAME,
  MAX_ORDER_ITEM_QUANTITY
} from '~/lib/constants'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  expectValidationError,
  Fixtures
} from '../helpers'

describe('public menu security (IDOR, leakage, tampering)', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('restaurant by slug does not leak private account fields', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })

    const result = await asAnonymous(() =>
      getRestaurantBySlugCached({ slug: ws.restaurant.slug })
    )
    expectData(result)
    const payload = result.data as Record<string, unknown>
    expect(payload.id).toBe(ws.restaurant.id)
    expect(payload).not.toHaveProperty('email')
    expect(payload).not.toHaveProperty('phone')
    expect(payload).not.toHaveProperty('gstin')
    expect(payload).not.toHaveProperty('pan')
    expect(payload).not.toHaveProperty('addressLine1')
  })

  test('menu items are scoped to the requested restaurant only', async () => {
    const a = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const b = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const opsA = await fx.ops(a.restaurant, { itemName: 'A Only' })
    const opsB = await fx.ops(b.restaurant, { itemName: 'B Only' })

    const menuA = await asAnonymous(() =>
      getMenuItemsCached({ restaurantId: a.restaurant.id })
    )
    expectData(menuA)
    expect(menuA.data!.some(i => i.id === opsA.menuItem.id)).toBe(true)
    expect(menuA.data!.some(i => i.id === opsB.menuItem.id)).toBe(false)
    // Public menu payload must not include restaurantId on each item
    for (const item of menuA.data!) {
      expect(item).not.toHaveProperty('restaurantId')
    }
  })

  test('table lookup requires matching restaurantId and active flag', async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })
    const opsA = await fx.ops(a.restaurant)

    // Correct restaurant + code
    const ok = await asAnonymous(() =>
      getTableCached({
        restaurantId: a.restaurant.id,
        code: opsA.table.code
      })
    )
    expectData(ok)
    expect(ok.data!.id).toBe(opsA.table.id)

    // The same code under a foreign restaurant id must not resolve
    const cross = await asAnonymous(() =>
      getTableCached({
        restaurantId: b.restaurant.id,
        code: opsA.table.code
      })
    )
    expect(cross?.data ?? null).toBeFalsy()

    await db
      .update(restaurantTablesTable)
      .set({ isActive: false })
      .where(eq(restaurantTablesTable.id, opsA.table.id))

    const inactive = await asAnonymous(() =>
      getTableCached({
        restaurantId: a.restaurant.id,
        code: opsA.table.code
      })
    )
    expect(inactive?.data ?? null).toBeFalsy()
  })

  test('a new link code cuts off guests who still hold the old one', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)
    const oldLink = {
      restaurantId: ws.restaurant.id,
      tableCode: ops.table.code
    }

    await asAnonymous(async () => {
      expectData(
        await addToCart({ ...oldLink, itemId: ops.menuItem.id, quantity: 1 })
      )
      const cart = await getCartItems(oldLink)
      expectData(cart)
      const cartItemId = cart.data![0]!.id

      const regenerated = await asUser(ws.owner, () =>
        regenerateTableCodeAction({
          id: ops.table.id,
          restaurantId: ws.restaurant.id
        })
      )
      expectData(regenerated)

      // The same browser, with its cart cookie, keeps the stale menu open
      expect((await getCartItems(oldLink))?.data ?? null).toBeNull()
      expectServerError(
        await addToCart({ ...oldLink, itemId: ops.menuItem.id, quantity: 1 }),
        'link no longer works'
      )
      expectServerError(
        await updateCartItemQuantity({ ...oldLink, cartItemId, quantity: 2 }),
        'link no longer works'
      )
      expectServerError(
        await removeCartItem({ ...oldLink, cartItemId }),
        'link no longer works'
      )
      expectServerError(
        await createOrderAction({
          ...oldLink,
          customerName: 'Old Link',
          customerPhone: '9876543210'
        }),
        'link no longer works'
      )
      expect(
        (
          await getTableCached({
            restaurantId: ws.restaurant.id,
            code: ops.table.code
          })
        )?.data ?? null
      ).toBeFalsy()

      expectData(
        await addToCart({
          restaurantId: ws.restaurant.id,
          tableCode: regenerated.data.code,
          itemId: ops.menuItem.id,
          quantity: 1
        })
      )
    })
  })

  test('cart and checkout reject a table that does not belong to the restaurant', async () => {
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

    await asAnonymous(async () => {
      // A table code from another restaurant must not create a cart session
      expect(
        (
          await addToCart({
            restaurantId: a.restaurant.id,
            tableCode: opsB.table.code,
            itemId: opsA.menuItem.id,
            quantity: 1
          })
        )?.data ?? null
      ).toBeNull()

      expect(
        (
          await getCartItems({
            restaurantId: a.restaurant.id,
            tableCode: opsB.table.code
          })
        )?.data ?? null
      ).toBeNull()

      expectServerError(
        await createOrderAction({
          restaurantId: a.restaurant.id,
          tableCode: opsB.table.code,
          customerName: 'Cross Table',
          customerPhone: '9876543210'
        })
      )
    })
  })

  test('cart item id from another guest cannot be updated or removed', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '25.00' })

    const victimCartItemId = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 3
      })
      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      return cart.data![0]!.id
    })

    await asAnonymous(async () => {
      // Attacker has a different cart cookie; using victim's cartItemId must no-op
      await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      await updateCartItemQuantity({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        cartItemId: victimCartItemId,
        quantity: 1
      })
      await removeCartItem({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        cartItemId: victimCartItemId
      })
    })

    // Victim cart line still has qty 3
    const row = await db.query.cartItemsTable.findFirst({
      where: eq(cartItemsTable.id, victimCartItemId)
    })
    expect(row?.quantity).toBe(3)
  })

  test('forged cart cookie for another table is discarded', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const t1 = await fx.ops(ws.restaurant, {
      menuPrice: '50.00',
      itemName: 'Table1 Item'
    })
    const t2 = await fx.ops(ws.restaurant, {
      menuPrice: '10.00',
      itemName: 'Table2 Item'
    })

    const stolenCartId = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: t1.table.code,
        itemId: t1.menuItem.id,
        quantity: 1
      })
      const jar = await cookies()
      return jar.get(
        `${CART_SESSION_COOKIE_NAME}_${ws.restaurant.id}_${t1.table.code}`
      )!.value
    })

    await asAnonymous(async () => {
      const jar = await cookies()
      jar.set(
        `${CART_SESSION_COOKIE_NAME}_${ws.restaurant.id}_${t2.table.code}`,
        stolenCartId
      )

      // Forged cookie for another table is discarded; read path does not mint a cart.
      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: t2.table.code
      })
      expect(cart?.data ?? null).toBeNull()

      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: t2.table.code,
        itemId: t2.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: t2.table.code,
        customerName: 'Table Bound',
        customerPhone: '9876543210'
      })
      expectData(order)

      const detail = await asUser(ws.staff, () =>
        getOrderByIdAction({
          orderId: order.data.id,
          restaurantId: ws.restaurant.id
        })
      )
      expectData(detail)
      expect(detail.data.tableId).toBe(t2.table.id)
      expect(detail.data.items[0]!.menuItemId).toBe(t2.menuItem.id)
      expect(Number(detail.data.total)).toBe(10)
    })
  })

  test('staff reads leave out the ids that identify a guest browser', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)
    const restaurantId = ws.restaurant.id

    const { orderId, guestId, cartId } = await asAnonymous(async () => {
      await addToCart({
        restaurantId,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId,
        tableCode: ops.table.code,
        customerName: 'Asha Rao',
        customerPhone: '9876543210'
      })
      expectData(order)
      const jar = await cookies()
      return {
        orderId: order.data.id,
        guestId: jar.get(GUEST_SESSION_COOKIE_NAME)!.value,
        cartId: jar.get(
          `${CART_SESSION_COOKIE_NAME}_${restaurantId}_${ops.table.code}`
        )!.value
      }
    })

    const reads = await asUser(ws.staff, async () => ({
      list: await getOrdersAction({ restaurantId, page: 1, limit: 10 }),
      detail: await getOrderByIdAction({ restaurantId, orderId }),
      session: await getLiveSessionAction({
        restaurantId,
        sessionId: ops.session.id
      })
    }))

    expectData(reads.list)
    expect(reads.list.data[0].map(order => order.id)).toEqual([orderId])
    for (const read of Object.values(reads)) {
      expectData<unknown>(read)
      const payload = JSON.stringify(read.data)
      expect(payload).not.toContain(guestId)
      expect(payload).not.toContain(cartId)
    }
  })

  test('guest cannot read or review another guest session orders', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '30.00' })

    const { orderId, guestId } = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Owner Guest',
        customerPhone: '9111111111',
        customerEmail: 'owner-guest@example.com'
      })
      expectData(order)
      const jar = await cookies()
      const guestId = jar.get(GUEST_SESSION_COOKIE_NAME)!.value
      return { orderId: order.data.id, guestId }
    })

    // Attacker tries the victim guest cookie and a fresh jar
    await asAnonymous(async () => {
      const jar = await cookies()
      jar.set(GUEST_SESSION_COOKIE_NAME, guestId)

      const info = await getGuestInfo()
      expectData(info)
      // Cookie is valid for the real guest: this models a stolen cookie, not IDOR by id
      expect(info.data!.name).toBe('Owner Guest')

      const recent = await getRecentGuestOrdersAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(recent)
      expect(recent.data.some(o => o.id === orderId)).toBe(true)
    })

    // Fresh jar: no session → no leakage of that order
    await asAnonymous(async () => {
      const info = await getGuestInfo()
      expect(info?.data ?? null).toBeNull()

      const recent = await getRecentGuestOrdersAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(recent)
      expect(recent.data).toEqual([])

      expectServerError(
        await submitOrderReviewAction({
          orderId,
          rating: 1,
          comment: 'stolen review'
        }),
        'session'
      )
    })

    // Stolen cookie still cannot review until completed; different guest still cannot
    await asAnonymous(async () => {
      const jar = await cookies()
      // mint a new guest by placing nothing and forging a non-existent guest
      jar.set(GUEST_SESSION_COOKIE_NAME, 'guest_session_attacker_forged_id')
      expectServerError(
        await submitOrderReviewAction({
          orderId,
          rating: 1
        }),
        'session'
      )
    })
  })

  test('getRecentGuestOrders does not return orders for other restaurants or tables', async () => {
    const a = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const b = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const opsA = await fx.ops(a.restaurant, { menuPrice: '20.00' })
    const opsB = await fx.ops(b.restaurant, { menuPrice: '20.00' })

    const orderId = await asAnonymous(async () => {
      await addToCart({
        restaurantId: a.restaurant.id,
        tableCode: opsA.table.code,
        itemId: opsA.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: a.restaurant.id,
        tableCode: opsA.table.code,
        customerName: 'Scoped Guest',
        customerPhone: '9222222222'
      })
      expectData(order)
      return order.data.id
    })

    await asAnonymous(async () => {
      // Re-use no cookie: empty
      const wrongRest = await getRecentGuestOrdersAction({
        restaurantId: b.restaurant.id,
        tableCode: opsB.table.code
      })
      expectData(wrongRest)
      expect(wrongRest.data.some(o => o.id === orderId)).toBe(false)
    })

    // Same guest cookie, wrong restaurant id
    await asAnonymous(async () => {
      // Place order path again would mint new guest; instead forge by reading DB guest
      const orderRow = await db.query.salesOrdersTable.findFirst({
        where: eq(salesOrdersTable.id, orderId),
        columns: { guestSessionId: true }
      })
      expect(orderRow?.guestSessionId).toBeTruthy()
      const jar = await cookies()
      jar.set(GUEST_SESSION_COOKIE_NAME, orderRow!.guestSessionId!)

      const wrongRest = await getRecentGuestOrdersAction({
        restaurantId: b.restaurant.id,
        tableCode: opsB.table.code
      })
      expectData(wrongRest)
      expect(wrongRest.data.some(o => o.id === orderId)).toBe(false)

      const wrongTable = await getRecentGuestOrdersAction({
        restaurantId: a.restaurant.id,
        tableCode: opsB.table.code
      })
      expectData(wrongTable)
      expect(wrongTable.data.some(o => o.id === orderId)).toBe(false)

      const ok = await getRecentGuestOrdersAction({
        restaurantId: a.restaurant.id,
        tableCode: opsA.table.code
      })
      expectData(ok)
      expect(ok.data.some(o => o.id === orderId)).toBe(true)
    })
  })

  test('checkout validation rejects bad phone, email, and overlong notes', async () => {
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

      expectValidationError(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          customerName: 'Bad Phone',
          customerPhone: 'not-a-phone'
        })
      )

      expectValidationError(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          customerName: 'Bad Email',
          customerPhone: '9876543210',
          customerEmail: 'not-an-email'
        })
      )

      expectValidationError(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          customerName: 'Long Notes',
          customerPhone: '9876543210',
          customerNotes: 'x'.repeat(501)
        })
      )
    })
  })

  test('cart quantity bounds are enforced by schema', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    await asAnonymous(async () => {
      expectValidationError(
        await addToCart({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          itemId: ops.menuItem.id,
          quantity: 0
        })
      )
      expectValidationError(
        await addToCart({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          itemId: ops.menuItem.id,
          quantity: MAX_ORDER_ITEM_QUANTITY + 1
        })
      )
      expectValidationError(
        await updateCartItemQuantity({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          cartItemId: 'cart_item_x',
          quantity: MAX_ORDER_ITEM_QUANTITY + 1
        })
      )
    })
  })

  test('forged guest cookie cannot claim an existing cart without a real guest row', async () => {
    // Regression: stale/forged guest ids must not FK-crash checkout or attach
    // a non-existent guest_session_id to carts.
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '15.00' })

    await asAnonymous(async () => {
      const jar = await cookies()
      jar.set(GUEST_SESSION_COOKIE_NAME, 'guest_session_totally_forged_id')

      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Recovered',
        customerPhone: '9333333333'
      })
      expectData(order)

      const fresh = jar.get(GUEST_SESSION_COOKIE_NAME)?.value
      expect(fresh).toBeTruthy()
      expect(fresh).not.toBe('guest_session_totally_forged_id')

      const guest = await db.query.guestSessionsTable.findFirst({
        where: eq(guestSessionsTable.id, fresh!)
      })
      expect(guest?.name).toBe('Recovered')
    })
  })

  test('ordering disabled blocks cart session creation (no cookie side effects usable for checkout)', async () => {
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

      const added = await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      expect(added?.data ?? null).toBeNull()

      const jar = await cookies()
      expect(
        jar.get(
          `${CART_SESSION_COOKIE_NAME}_${ws.restaurant.id}_${ops.table.code}`
        )
      ).toBeUndefined()
    })
  })

  test('public menu payload omits internal and tax fields', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    await fx.ops(ws.restaurant, { itemName: 'Public Dish' })

    const menu = await asAnonymous(() =>
      getMenuItemsCached({ restaurantId: ws.restaurant.id })
    )
    expectData(menu)
    expect(menu.data!.length).toBeGreaterThan(0)

    for (const item of menu.data!) {
      const row = item as Record<string, unknown>
      expect(row).not.toHaveProperty('restaurantId')
      expect(row).not.toHaveProperty('taxClassId')
      expect(row).not.toHaveProperty('isTaxable')
      expect(row).not.toHaveProperty('sortOrder')
      expect(row).not.toHaveProperty('status')
      expect(row).not.toHaveProperty('categoryId')
      expect(row).not.toHaveProperty('createdAt')
      expect(row).not.toHaveProperty('updatedAt')
    }
  })

  test('inactive table cannot open a cart or check out', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '20.00' })

    await db
      .update(restaurantTablesTable)
      .set({ isActive: false })
      .where(eq(restaurantTablesTable.id, ops.table.id))

    await asAnonymous(async () => {
      expect(
        (
          await getCartItems({
            restaurantId: ws.restaurant.id,
            tableCode: ops.table.code
          })
        )?.data ?? null
      ).toBeNull()

      expect(
        (
          await addToCart({
            restaurantId: ws.restaurant.id,
            tableCode: ops.table.code,
            itemId: ops.menuItem.id,
            quantity: 1
          })
        )?.data ?? null
      ).toBeNull()

      expectServerError(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          customerName: 'Inactive Table',
          customerPhone: '9876543210'
        })
      )
    })
  })

  test('deactivating a table mid-cart blocks further cart access and checkout', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '22.00' })

    await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })

      await db
        .update(restaurantTablesTable)
        .set({ isActive: false })
        .where(eq(restaurantTablesTable.id, ops.table.id))

      expect(
        (
          await getCartItems({
            restaurantId: ws.restaurant.id,
            tableCode: ops.table.code
          })
        )?.data ?? null
      ).toBeNull()

      expectServerError(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          customerName: 'Table Closed',
          customerPhone: '9876543210'
        })
      )
    })
  })

  test('draft or archived cart line is dropped and does not place an order', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '18.00' })

    await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })

      await db
        .update(menuItemsTable)
        .set({ status: 'draft' })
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
          customerName: 'Draft Item',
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

    // Restore for archived path in a fresh jar
    await db
      .update(menuItemsTable)
      .set({ status: 'active', isAvailable: true })
      .where(eq(menuItemsTable.id, ops.menuItem.id))

    await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })

      await db
        .update(menuItemsTable)
        .set({ status: 'archived' })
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
          customerName: 'Archived Item',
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
  })

  test('review schema rejects invalid rating and overlong comment', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '12.00' })

    const orderId = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Review Bounds',
        customerPhone: '9444444444'
      })
      expectData(order)
      return order.data.id
    })

    await asAnonymous(async () => {
      expectValidationError(
        await submitOrderReviewAction({
          orderId,
          rating: 0
        })
      )
      expectValidationError(
        await submitOrderReviewAction({
          orderId,
          rating: 6
        })
      )
      expectValidationError(
        await submitOrderReviewAction({
          orderId,
          rating: 5,
          comment: 'x'.repeat(3001)
        })
      )
    })
  })

  test('guest cannot review a cancelled order', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '16.00' })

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
        customerName: 'Cancelled Review',
        customerPhone: '9555555555'
      })
      expectData(order)

      expectData(
        await asUser(ws.staff, () =>
          updateOrderStatusAction({
            orderId: order.data.id,
            restaurantId: ws.restaurant.id,
            status: 'cancelled'
          })
        )
      )

      expectServerError(
        await submitOrderReviewAction({
          orderId: order.data.id,
          rating: 1,
          comment: 'should not land'
        }),
        'completed'
      )
    })
  })

  test('guest cannot review an order that is not theirs', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '18.00' })

    await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      expectData(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          customerName: 'Review Guest',
          customerPhone: '9666666666'
        })
      )

      expectServerError(
        await submitOrderReviewAction({
          orderId: 'sales_order_missing',
          rating: 5
        }),
        'not found'
      )
    })
  })

  test('getRecentGuestOrders returns nothing after the table session ends', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '14.00' })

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
        customerName: 'Session End',
        customerPhone: '9666666666'
      })
      expectData(order)

      const before = await getRecentGuestOrdersAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(before)
      expect(before.data.some(o => o.id === order.data.id)).toBe(true)

      // Payload must not expose customer contact fields or guest session ids
      const row = before.data.find(o => o.id === order.data.id)! as Record<
        string,
        unknown
      >
      expect(row).not.toHaveProperty('customerPhone')
      expect(row).not.toHaveProperty('customerEmail')
      expect(row).not.toHaveProperty('customerName')
      expect(row).not.toHaveProperty('guestSessionId')
      expect(row).not.toHaveProperty('cartId')

      await db
        .update(restaurantTableSessionsTable)
        .set({ endedAt: new Date() })
        .where(eq(restaurantTableSessionsTable.id, ops.session.id))

      const after = await getRecentGuestOrdersAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(after)
      expect(after.data).toEqual([])
    })
  })

  test('empty and oversized string inputs are rejected by cart and checkout schemas', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    await asAnonymous(async () => {
      expectValidationError(
        await addToCart({
          restaurantId: '',
          tableCode: ops.table.code,
          itemId: ops.menuItem.id,
          quantity: 1
        })
      )
      expectValidationError(
        await addToCart({
          restaurantId: ws.restaurant.id,
          tableCode: '',
          itemId: ops.menuItem.id,
          quantity: 1
        })
      )
      expectValidationError(
        await updateCartItemQuantity({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          cartItemId: 'cart_item_x',
          quantity: -1
        })
      )
      expectValidationError(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          customerName: '',
          customerPhone: '9876543210'
        })
      )
      expectValidationError(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          customerName: 'x'.repeat(256),
          customerPhone: '9876543210'
        })
      )
    })
  })
})
