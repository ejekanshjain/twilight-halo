import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { getOrderByIdAction } from '~/app/(app)/actions/orders'
import { upsertTaxClassAction } from '~/app/(app)/actions/tax-classes'
import {
  addToCart,
  getCartItems,
  updateCartItemQuantity
} from '~/app/(menu)/actions/cart'
import { getMenuItemsCached } from '~/app/(menu)/actions/menu-items'
import { createOrderAction } from '~/app/(menu)/actions/order'
import { db } from '~/db'
import {
  cartItemAddOnsTable,
  cartItemsTable,
  menuItemAddOnsTable,
  menuItemsTable
} from '~/db/schema'
import { MAX_CART_TOTAL_ITEMS, MAX_ORDER_ITEM_QUANTITY } from '~/lib/constants'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  Fixtures
} from '../helpers'

describe('public menu add-ons (cart + checkout)', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('menu lists add-on groups and options for active items', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { itemName: 'Buildable Bowl' })
    const groups = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Protein',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1,
        options: [
          { name: 'Tofu', price: '0' },
          { name: 'Paneer', price: '40' }
        ]
      }
    ])

    const menu = await asAnonymous(() =>
      getMenuItemsCached({ restaurantId: ws.restaurant.id })
    )
    expectData(menu)
    const item = menu.data!.find(i => i.id === ops.menuItem.id)
    expect(item).toBeDefined()
    expect(item!.addOnGroups).toHaveLength(1)
    expect(item!.addOnGroups[0]!.name).toBe('Protein')
    expect(item!.addOnGroups[0]!.addOns.map(a => a.id).sort()).toEqual(
      groups[0]!.options.map(o => o.id).sort()
    )
  })

  test('required add-on must be selected; valid selection prices the cart', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const [size] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Size',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1,
        options: [
          { name: 'Regular', price: '0' },
          { name: 'Large', price: '30' }
        ]
      }
    ])
    const large = size!.options.find(o => o.name === 'Large')!

    await asAnonymous(async () => {
      expectServerError(
        await addToCart({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          itemId: ops.menuItem.id,
          quantity: 1
        }),
        'Select options'
      )

      const added = await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 2,
        addOnIds: [large.id]
      })
      expect(added?.data).toBe(true)

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data).toHaveLength(1)
      expect(cart.data![0]!.quantity).toBe(2)
      expect(cart.data![0]!.price).toBe('100.00')
      expect(cart.data![0]!.priceWithAddOns).toBe('130.00')
      expect(cart.data![0]!.addOns).toHaveLength(1)
      expect(cart.data![0]!.addOns![0]!.name).toBe('Large')
      expect(cart.data![0]!.addOns![0]!.price).toBe('30')
      expect(cart.data![0]!.error).toBe(false)
    })
  })

  test('foreign and unavailable add-on ids are rejected', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const other = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })
    const otherOps = await fx.ops(other.restaurant)
    const [own] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Extras',
        isRequired: false,
        options: [
          { name: 'Sauce', price: '10' },
          { name: 'Sold Out', price: '5', isAvailable: false }
        ]
      }
    ])
    const [foreign] = await fx.addOnGroups(otherOps.menuItem.id, [
      {
        name: 'Other Extras',
        options: [{ name: 'Steal', price: '1' }]
      }
    ])
    const sauce = own!.options.find(o => o.name === 'Sauce')!
    const soldOut = own!.options.find(o => o.name === 'Sold Out')!
    const steal = foreign!.options[0]!

    await asAnonymous(async () => {
      expectServerError(
        await addToCart({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          itemId: ops.menuItem.id,
          quantity: 1,
          addOnIds: [steal.id]
        }),
        'unavailable'
      )

      expectServerError(
        await addToCart({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          itemId: ops.menuItem.id,
          quantity: 1,
          addOnIds: [soldOut.id]
        }),
        'unavailable'
      )

      expectServerError(
        await addToCart({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          itemId: ops.menuItem.id,
          quantity: 1,
          addOnIds: [sauce.id, 'menu_item_add_on_forged']
        }),
        'unavailable'
      )

      const ok = await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1,
        addOnIds: [sauce.id]
      })
      expect(ok?.data).toBe(true)
    })
  })

  test('same add-ons merge quantity; different add-ons stay separate lines', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '80.00' })
    const [toppings] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Toppings',
        maxSelections: 2,
        options: [
          { name: 'Cheese', price: '20' },
          { name: 'Olives', price: '15' }
        ]
      }
    ])
    const cheese = toppings!.options.find(o => o.name === 'Cheese')!
    const olives = toppings!.options.find(o => o.name === 'Olives')!

    await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1,
        addOnIds: [cheese.id]
      })
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 2,
        addOnIds: [cheese.id]
      })
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1,
        addOnIds: [olives.id]
      })

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data).toHaveLength(2)
      const cheeseLine = cart.data!.find(i =>
        i.addOns?.some(a => a.addOnId === cheese.id)
      )
      const oliveLine = cart.data!.find(i =>
        i.addOns?.some(a => a.addOnId === olives.id)
      )
      expect(cheeseLine?.quantity).toBe(3)
      expect(cheeseLine?.priceWithAddOns).toBe('100.00')
      expect(oliveLine?.quantity).toBe(1)
      expect(oliveLine?.priceWithAddOns).toBe('95.00')
    })
  })

  test('duplicate add-on ids in one request insert once and do not double-charge', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })
    const [group] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Side',
        maxSelections: 1,
        options: [{ name: 'Fries', price: '25' }]
      }
    ])
    const fries = group!.options[0]!

    await asAnonymous(async () => {
      const added = await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1,
        addOnIds: [fries.id, fries.id, fries.id]
      })
      expect(added?.data).toBe(true)

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data![0]!.priceWithAddOns).toBe('75.00')
      expect(cart.data![0]!.addOns).toHaveLength(1)

      const rows = await db.query.cartItemAddOnsTable.findMany({
        where: eq(cartItemAddOnsTable.cartItemId, cart.data![0]!.id)
      })
      expect(rows).toHaveLength(1)
    })
  })

  test('checkout snapshots add-ons onto the order and charges base + add-ons', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const groups = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Size',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1,
        options: [
          { name: 'Regular', price: '0' },
          { name: 'Large', price: '40' }
        ]
      },
      {
        name: 'Extras',
        maxSelections: 2,
        options: [
          { name: 'Corn', price: '20' },
          { name: 'Avocado', price: '35' }
        ]
      }
    ])
    const large = groups[0]!.options.find(o => o.name === 'Large')!
    const corn = groups[1]!.options.find(o => o.name === 'Corn')!

    const order = await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 2,
        addOnIds: [large.id, corn.id]
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Add-On Guest',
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
    // unit (100 + 40 + 20) * qty 2 = 320
    expect(Number(detail.data.total)).toBe(320)
    expect(detail.data.items).toHaveLength(1)
    expect(detail.data.items[0]!.quantity).toBe(2)
    expect(detail.data.items[0]!.addOns).toHaveLength(2)
    expect(detail.data.items[0]!.addOns.map(a => a.addOnName).sort()).toEqual([
      'Corn',
      'Large'
    ])
    expect(
      detail.data.items[0]!.addOns.map(a => Number(a.unitPrice)).sort()
    ).toEqual([20, 40])
  })

  test('taxable order taxes the price with add-ons', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const [group] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Boost',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1,
        options: [{ name: 'Premium', price: '100' }]
      }
    ])
    const premium = group!.options[0]!

    const taxClass = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'GST 10%',
        isDefault: true,
        includedInPrice: false,
        rates: [{ name: 'GST', rate: 10 }]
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
        quantity: 1,
        addOnIds: [premium.id]
      })
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Taxed Add-On',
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
    // (100 base + 100 add-on) + 10% = 220
    expect(Number(detail.data.total)).toBe(220)
    expect(Number(detail.data.totalTax)).toBe(20)
  })

  test('a cart line with an unavailable add-on is dropped and does not place an order', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '60.00' })
    const [group] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Dressing',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1,
        options: [{ name: 'Ranch', price: '0' }]
      }
    ])
    const ranch = group!.options[0]!

    await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1,
        addOnIds: [ranch.id]
      })

      await db
        .update(menuItemAddOnsTable)
        .set({ isAvailable: false })
        .where(eq(menuItemAddOnsTable.id, ranch.id))

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data![0]!.error).toBe(true)

      expectServerError(
        await createOrderAction({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          customerName: 'Stale Add-On',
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

  test('maxSelections on a group is enforced at add time', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)
    const [group] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Toppings',
        maxSelections: 1,
        options: [
          { name: 'A', price: '5' },
          { name: 'B', price: '5' }
        ]
      }
    ])

    expectServerError(
      await asAnonymous(() =>
        addToCart({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          itemId: ops.menuItem.id,
          quantity: 1,
          addOnIds: group!.options.map(o => o.id)
        })
      ),
      'up to'
    )
  })

  test('merging quantity stops at MAX_ORDER_ITEM_QUANTITY', async () => {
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
        quantity: MAX_ORDER_ITEM_QUANTITY
      })
      expectServerError(
        await addToCart({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          itemId: ops.menuItem.id,
          quantity: 1
        }),
        `at most ${MAX_ORDER_ITEM_QUANTITY}`
      )

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data![0]!.quantity).toBe(MAX_ORDER_ITEM_QUANTITY)
    })
  })

  test('cart rejects a new line once MAX_CART_TOTAL_ITEMS is reached', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant)

    // One real menu item, many cart lines via distinct add-on combinations
    const options = Array.from(
      { length: MAX_CART_TOTAL_ITEMS + 1 },
      (_, i) => ({
        name: `Opt ${i}`,
        price: '1'
      })
    )
    const [group] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Variant',
        maxSelections: 1,
        options
      }
    ])

    await asAnonymous(async () => {
      for (let i = 0; i < MAX_CART_TOTAL_ITEMS; i++) {
        const added = await addToCart({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          itemId: ops.menuItem.id,
          quantity: 1,
          addOnIds: [group!.options[i]!.id]
        })
        expect(added?.data).toBe(true)
      }

      expectServerError(
        await addToCart({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          itemId: ops.menuItem.id,
          quantity: 1,
          addOnIds: [group!.options[MAX_CART_TOTAL_ITEMS]!.id]
        }),
        `at most ${MAX_CART_TOTAL_ITEMS}`
      )

      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data).toHaveLength(MAX_CART_TOTAL_ITEMS)
    })
  })

  test('update quantity to zero removes an add-on line and its add-on rows', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '40.00' })
    const [group] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Dip',
        options: [{ name: 'Ketchup', price: '5' }]
      }
    ])

    await asAnonymous(async () => {
      await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1,
        addOnIds: [group!.options[0]!.id]
      })
      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      const cartItemId = cart.data![0]!.id

      await updateCartItemQuantity({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        cartItemId,
        quantity: 0
      })

      const after = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(after)
      expect(after.data).toEqual([])

      const orphanAddOns = await db.query.cartItemAddOnsTable.findMany({
        where: eq(cartItemAddOnsTable.cartItemId, cartItemId)
      })
      expect(orphanAddOns).toHaveLength(0)

      const orphanItems = await db.query.cartItemsTable.findMany({
        where: eq(cartItemsTable.id, cartItemId)
      })
      expect(orphanItems).toHaveLength(0)
    })
  })
})
