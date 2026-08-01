import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { addToCart, getCartItems } from '~/app/(menu)/actions/cart'
import { handleCartSession, handleGuestSession } from '~/app/(menu)/actions/lib'
import { createOrderAction } from '~/app/(menu)/actions/order'
import { db } from '~/db'
import { cartsTable, guestSessionsTable } from '~/db/schema'
import { asAnonymous, expectData, Fixtures } from '../helpers'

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
        tableId: ops.table.id
      })
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id,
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
        tableId: ops.table.id,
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
      const cartId = await handleCartSession(ws.restaurant.id, ops.table.id)
      expect(cartId).toBeTruthy()

      const guestId = await handleGuestSession(true)
      await handleCartSession(ws.restaurant.id, ops.table.id, guestId)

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
      const cartId = await handleCartSession(
        ws.restaurant.id,
        ops.table.id,
        firstGuest
      )
      expect(cartId).toBeTruthy()

      // A distinct guest row (not the cookie-backed session) must not steal the cart
      const [secondGuest] = await db
        .insert(guestSessionsTable)
        .values({ name: 'Other guest' })
        .returning({ id: guestSessionsTable.id })
      expect(secondGuest?.id).toBeTruthy()
      expect(secondGuest!.id).not.toBe(firstGuest)

      await handleCartSession(ws.restaurant.id, ops.table.id, secondGuest!.id)

      const cart = await db.query.cartsTable.findFirst({
        where: eq(cartsTable.id, cartId!),
        columns: { guestSessionId: true }
      })
      expect(cart?.guestSessionId).toBe(firstGuest)
    })
  })
})
