import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { getOrderByIdAction } from '~/app/(app)/actions/orders'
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
  restaurantTablesTable,
  salesOrdersTable
} from '~/db/schema'
import {
  CART_SESSION_COOKIE_NAME,
  GUEST_SESSION_COOKIE_NAME,
  MAX_CART_ITEM_QUANTITY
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

    // Correct restaurant + slug
    const ok = await asAnonymous(() =>
      getTableCached({
        restaurantId: a.restaurant.id,
        slug: opsA.table.slug
      })
    )
    expectData(ok)
    expect(ok.data!.id).toBe(opsA.table.id)

    // Same slug under a foreign restaurant id must not resolve
    const cross = await asAnonymous(() =>
      getTableCached({
        restaurantId: b.restaurant.id,
        slug: opsA.table.slug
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
        slug: opsA.table.slug
      })
    )
    expect(inactive?.data ?? null).toBeFalsy()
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
      // Mismatched restaurantId + tableId must not create a cart session
      expect(
        (
          await addToCart({
            restaurantId: a.restaurant.id,
            tableId: opsB.table.id,
            itemId: opsA.menuItem.id,
            quantity: 1
          })
        )?.data ?? null
      ).toBeNull()

      expect(
        (
          await getCartItems({
            restaurantId: a.restaurant.id,
            tableId: opsB.table.id
          })
        )?.data ?? null
      ).toBeNull()

      expectServerError(
        await createOrderAction({
          restaurantId: a.restaurant.id,
          tableId: opsB.table.id,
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
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 3
      })
      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
      expectData(cart)
      return cart.data![0]!.id
    })

    await asAnonymous(async () => {
      // Attacker has a different cart cookie; using victim's cartItemId must no-op
      await getCartItems({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
      await updateCartItemQuantity({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        cartItemId: victimCartItemId,
        quantity: 1
      })
      await removeCartItem({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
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
        tableId: t1.table.id,
        itemId: t1.menuItem.id,
        quantity: 1
      })
      const jar = await cookies()
      return jar.get(
        `${CART_SESSION_COOKIE_NAME}_${ws.restaurant.id}_${t1.table.id}`
      )!.value
    })

    await asAnonymous(async () => {
      const jar = await cookies()
      jar.set(
        `${CART_SESSION_COOKIE_NAME}_${ws.restaurant.id}_${t2.table.id}`,
        stolenCartId
      )

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableId: t2.table.id
      })
      expectData(cart)
      expect(cart.data).toEqual([])

      await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: t2.table.id,
        itemId: t2.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableId: t2.table.id,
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

  test('guest cannot read or review another guest session orders', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '30.00' })

    const { orderId, guestId } = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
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
        tableId: ops.table.id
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
        tableId: ops.table.id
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
        tableId: opsA.table.id,
        itemId: opsA.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: a.restaurant.id,
        tableId: opsA.table.id,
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
        tableId: opsB.table.id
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
        tableId: opsB.table.id
      })
      expectData(wrongRest)
      expect(wrongRest.data.some(o => o.id === orderId)).toBe(false)

      const wrongTable = await getRecentGuestOrdersAction({
        restaurantId: a.restaurant.id,
        tableId: opsB.table.id
      })
      expectData(wrongTable)
      expect(wrongTable.data.some(o => o.id === orderId)).toBe(false)

      const ok = await getRecentGuestOrdersAction({
        restaurantId: a.restaurant.id,
        tableId: opsA.table.id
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
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1
      })

      expectValidationError(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableId: ops.table.id,
          customerName: 'Bad Phone',
          customerPhone: 'not-a-phone'
        })
      )

      expectValidationError(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableId: ops.table.id,
          customerName: 'Bad Email',
          customerPhone: '9876543210',
          customerEmail: 'not-an-email'
        })
      )

      expectValidationError(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableId: ops.table.id,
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
          tableId: ops.table.id,
          itemId: ops.menuItem.id,
          quantity: 0
        })
      )
      expectValidationError(
        await addToCart({
          restaurantId: ws.restaurant.id,
          tableId: ops.table.id,
          itemId: ops.menuItem.id,
          quantity: MAX_CART_ITEM_QUANTITY + 1
        })
      )
      expectValidationError(
        await updateCartItemQuantity({
          restaurantId: ws.restaurant.id,
          tableId: ops.table.id,
          cartItemId: 'cart_item_x',
          quantity: MAX_CART_ITEM_QUANTITY + 1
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
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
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
        tableId: ops.table.id
      })
      expect(cart?.data ?? null).toBeNull()

      const added = await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
        itemId: ops.menuItem.id,
        quantity: 1
      })
      expect(added?.data ?? null).toBeNull()

      const jar = await cookies()
      expect(
        jar.get(
          `${CART_SESSION_COOKIE_NAME}_${ws.restaurant.id}_${ops.table.id}`
        )
      ).toBeUndefined()
    })
  })
})
