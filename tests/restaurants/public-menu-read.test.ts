import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { addToCart, getCartItems } from '~/app/(menu)/actions/cart'
import { getGuestInfo } from '~/app/(menu)/actions/guest'
import { getMenuItemsCached } from '~/app/(menu)/actions/menu-items'
import { createOrderAction } from '~/app/(menu)/actions/order'
import { getRestaurantBySlugCached } from '~/app/(menu)/actions/restaurant'
import { getTableCached } from '~/app/(menu)/actions/table'
import { db } from '~/db'
import { menuItemsTable } from '~/db/schema'
import { asAnonymous, expectData, Fixtures } from '../helpers'

describe('public menu reads (guest QR surface)', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('guest can load restaurant by slug and active table by slug', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    const restaurant = await asAnonymous(() =>
      getRestaurantBySlugCached({ slug: ws.restaurant.slug })
    )
    expectData(restaurant)
    expect(restaurant.data!.id).toBe(ws.restaurant.id)
    expect(restaurant.data!.enableOrdering).toBe(true)

    const table = await asAnonymous(() =>
      getTableCached({
        restaurantId: ws.restaurant.id,
        code: ops.table.code
      })
    )
    expectData(table)
    expect(table.data!.id).toBe(ops.table.id)

    // Unknown slug → null/undefined data
    const missingRest = await asAnonymous(() =>
      getRestaurantBySlugCached({ slug: 'no-such-slug-xyz' })
    )
    expect(missingRest?.data ?? null).toBeFalsy()

    const missingTable = await asAnonymous(() =>
      getTableCached({
        restaurantId: ws.restaurant.id,
        code: 'nosuchtable1'
      })
    )
    expect(missingTable?.data ?? null).toBeFalsy()
  })

  test('public menu lists only active items for the restaurant', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { itemName: 'Active Dish' })

    // Create an inactive item that must not appear
    const inactive = await fx.ops(ws.restaurant, { itemName: 'Hidden Draft' })
    await db
      .update(menuItemsTable)
      .set({ status: 'draft', isAvailable: false })
      .where(eq(menuItemsTable.id, inactive.menuItem.id))

    const archived = await fx.ops(ws.restaurant, { itemName: 'Archived Dish' })
    await db
      .update(menuItemsTable)
      .set({ status: 'archived' })
      .where(eq(menuItemsTable.id, archived.menuItem.id))

    const menu = await asAnonymous(() =>
      getMenuItemsCached({ restaurantId: ws.restaurant.id })
    )
    expectData(menu)
    expect(menu.data!.some(i => i.id === ops.menuItem.id)).toBe(true)
    expect(menu.data!.some(i => i.name === 'Active Dish')).toBe(true)
    expect(menu.data!.some(i => i.id === inactive.menuItem.id)).toBe(false)
    expect(menu.data!.some(i => i.id === archived.menuItem.id)).toBe(false)
  })

  test('public menu for an unknown restaurant id returns an empty list', async () => {
    const menu = await asAnonymous(() =>
      getMenuItemsCached({ restaurantId: 'restaurant_does_not_exist_xxxxx' })
    )
    expectData(menu)
    expect(menu.data).toEqual([])
  })

  test('public menu includes add-on groups when configured', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { itemName: 'Customizable' })
    await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Spice',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1,
        options: [
          { name: 'Mild', price: '0' },
          { name: 'Hot', price: '0', isAvailable: false }
        ]
      }
    ])

    const menu = await asAnonymous(() =>
      getMenuItemsCached({ restaurantId: ws.restaurant.id })
    )
    expectData(menu)
    const item = menu.data!.find(i => i.id === ops.menuItem.id)
    expect(item?.addOnGroups?.[0]?.name).toBe('Spice')
    expect(item?.addOnGroups?.[0]?.addOns).toHaveLength(2)
    expect(
      item?.addOnGroups?.[0]?.addOns.find(a => a.name === 'Hot')?.isAvailable
    ).toBe(false)
  })

  test('getGuestInfo is null without session; populated after checkout', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '15.00' })

    const empty = await asAnonymous(() => getGuestInfo())
    expect(empty?.data ?? null).toBeNull()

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
        customerName: 'Guest Info',
        customerPhone: '9123456780',
        customerEmail: 'guestinfo@example.com'
      })
      expectData(order)

      const info = await getGuestInfo()
      expectData(info)
      expect(info.data!.name).toBe('Guest Info')
      expect(info.data!.phone).toBe('9123456780')
      expect(info.data!.email).toBe('guestinfo@example.com')

      // Cart still readable after order (empty)
      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data).toEqual([])
    })
  })
})
