import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { cookies } from 'next/headers'
import { addToCart, getCartItems } from '~/app/(menu)/actions/cart'
import { handleCartSession, handleGuestSession } from '~/app/(menu)/actions/lib'
import { createOrderAction } from '~/app/(menu)/actions/order'
import { db } from '~/db'
import { cartsTable, guestSessionsTable } from '~/db/schema'
import { GUEST_SESSION_COOKIE_NAME } from '~/lib/constants'
import { asAnonymous, expectData, Fixtures } from '../helpers'

describe('cart session creation', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('getCartItems does not insert a cart when there is no cookie', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })

    await asAnonymous(async () => {
      const result = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expect(result?.data ?? null).toBeNull()

      const rows = await db.query.cartsTable.findMany({
        where: eq(cartsTable.restaurantId, ws.restaurant.id),
        columns: { id: true }
      })
      expect(rows).toEqual([])
    })
  })

  test('addToCart mints a cart; later getCartItems reuses it without a second insert', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })

    await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })

      const before = await db.query.cartsTable.findMany({
        where: eq(cartsTable.restaurantId, ws.restaurant.id),
        columns: { id: true }
      })
      expect(before).toHaveLength(1)

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data).toHaveLength(1)

      const after = await db.query.cartsTable.findMany({
        where: eq(cartsTable.restaurantId, ws.restaurant.id),
        columns: { id: true }
      })
      expect(after).toHaveLength(1)
      expect(after[0]!.id).toBe(before[0]!.id)
    })
  })
})

describe('cart guestSessionId claim', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('checkout claims a cart that was created earlier without a guest', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })

    await asAnonymous(async () => {
      await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })

      const before = await db.query.cartsTable.findFirst({
        where: eq(cartsTable.restaurantId, ws.restaurant.id),
        columns: { id: true, guestSessionId: true }
      })
      expect(before).toBeDefined()
      expect(before!.guestSessionId).toBeNull()

      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Claim Guest',
        customerPhone: '9876543210'
      })
      expectData(order)

      const after = await db.query.cartsTable.findFirst({
        where: eq(cartsTable.id, before!.id),
        columns: { id: true, guestSessionId: true }
      })
      expect(after?.guestSessionId).toBeTruthy()
    })
  })

  test('re-call with guest claims an existing unclaimed cart (conflict path)', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })

    await asAnonymous(async () => {
      const cartId = (
        await handleCartSession({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          create: true
        })
      )?.id
      expect(cartId).toBeTruthy()

      const guestId = await handleGuestSession(true)
      await handleCartSession({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        guestSessionId: guestId,
        create: false
      })

      const cart = await db.query.cartsTable.findFirst({
        where: eq(cartsTable.id, cartId!),
        columns: { guestSessionId: true }
      })
      expect(cart?.guestSessionId).toBe(guestId)
    })
  })

  test('does not reassign a cart that already has a different guest', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })

    await asAnonymous(async () => {
      const firstGuest = await handleGuestSession(true)
      const cartId = (
        await handleCartSession({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          guestSessionId: firstGuest,
          create: true
        })
      )?.id
      expect(cartId).toBeTruthy()

      // A distinct guest row (not the cookie-backed session) must not steal the cart
      const [secondGuest] = await db
        .insert(guestSessionsTable)
        .values({ name: 'Other guest' })
        .returning({ id: guestSessionsTable.id })
      expect(secondGuest?.id).toBeTruthy()
      expect(secondGuest!.id).not.toBe(firstGuest)

      await handleCartSession({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        guestSessionId: secondGuest!.id,
        create: false
      })

      const cart = await db.query.cartsTable.findFirst({
        where: eq(cartsTable.id, cartId!),
        columns: { guestSessionId: true }
      })
      expect(cart?.guestSessionId).toBe(firstGuest)
    })
  })

  test('stale guest cookie after DB wipe mints a new session and still checks out', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })

    await asAnonymous(async () => {
      const jar = await cookies()
      // Simulate a browser cookie left over from a previous DB (reset, migrate wipe)
      const staleGuestId = 'guest_session_stale_after_db_reset_xxxxxxxx'
      jar.set(GUEST_SESSION_COOKIE_NAME, staleGuestId)

      await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1
      })

      const order = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Recovered Guest',
        customerPhone: '9876543210'
      })
      expectData(order)

      const freshGuestId = jar.get(GUEST_SESSION_COOKIE_NAME)?.value
      expect(freshGuestId).toBeTruthy()
      expect(freshGuestId).not.toBe(staleGuestId)

      const guestRow = await db.query.guestSessionsTable.findFirst({
        where: eq(guestSessionsTable.id, freshGuestId!),
        columns: { id: true, name: true }
      })
      expect(guestRow?.id).toBe(freshGuestId)
      expect(guestRow?.name).toBe('Recovered Guest')

      const cart = await db.query.cartsTable.findFirst({
        where: eq(cartsTable.restaurantId, ws.restaurant.id),
        columns: { guestSessionId: true }
      })
      expect(cart?.guestSessionId).toBe(freshGuestId)
    })
  })

  test('stale guest cookie without create returns undefined and clears cookie', async () => {
    await asAnonymous(async () => {
      const jar = await cookies()
      jar.set(
        GUEST_SESSION_COOKIE_NAME,
        'guest_session_missing_from_db_yyyyyyyy'
      )

      const result = await handleGuestSession()
      expect(result).toBeUndefined()
      expect(jar.get(GUEST_SESSION_COOKIE_NAME)).toBeUndefined()
    })
  })
})
