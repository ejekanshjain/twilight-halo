import { afterEach, describe, expect, test } from 'bun:test'
import { and, eq } from 'drizzle-orm'
import { createSessionOrderAction } from '~/app/(app)/actions/live-sessions'
import { upsertMenuItemAction } from '~/app/(app)/actions/menu'
import {
  getOrderByIdAction,
  updateOrderItemsAction
} from '~/app/(app)/actions/orders'
import { upsertTaxClassAction } from '~/app/(app)/actions/tax-classes'
import { addToCart, getCartItems } from '~/app/(menu)/actions/cart'
import { createOrderAction } from '~/app/(menu)/actions/order'
import { db } from '~/db'
import {
  menuItemAddOnsTable,
  menuItemsTable,
  restaurantsTable,
  salesOrderItemAddOnsTable,
  salesOrderItemTaxRatesTable
} from '~/db/schema'
import {
  asAnonymous,
  asUser,
  expectData,
  expectMoney,
  expectServerError,
  expectValidationError,
  Fixtures
} from '../helpers'

type Workspace = Awaited<ReturnType<Fixtures['workspace']>>

const restaurants = {
  US: {
    country: 'US',
    currencyCode: 'USD',
    postalCode: '10001',
    gstin: null,
    pan: null,
    taxRounding: 'line' as const,
    roundingMode: 'half_up' as const,
    enableOrdering: true
  },
  IN: {
    country: 'IN',
    currencyCode: 'INR',
    taxRounding: 'line' as const,
    roundingMode: 'half_up' as const,
    enableOrdering: true
  },
  KW: {
    country: 'KW',
    currencyCode: 'KWD',
    postalCode: '13001',
    gstin: null,
    pan: null,
    taxRounding: 'line' as const,
    roundingMode: 'half_up' as const,
    enableOrdering: true
  },
  JP: {
    country: 'JP',
    currencyCode: 'JPY',
    postalCode: '100-0001',
    gstin: null,
    pan: null,
    taxRounding: 'invoice' as const,
    roundingMode: 'down' as const,
    enableOrdering: true
  }
}

/** Create a tax class through the action and attach it to a menu item. */
async function taxItem(
  ws: Workspace,
  menuItemId: string,
  options: {
    name: string
    includedInPrice: boolean
    rates: { name: string; rate: number }[]
  }
) {
  const taxClass = await asUser(ws.owner, () =>
    upsertTaxClassAction({
      restaurantId: ws.restaurant.id,
      name: options.name,
      isDefault: false,
      includedInPrice: options.includedInPrice,
      rates: options.rates
    })
  )
  expectData(taxClass)
  await db
    .update(menuItemsTable)
    .set({ isTaxable: true, taxClassId: taxClass.data.id })
    .where(eq(menuItemsTable.id, menuItemId))
  return taxClass.data
}

async function guestCheckout(
  ws: Workspace,
  tableCode: string,
  lines: { itemId: string; quantity: number; addOnIds?: string[] }[]
) {
  return asAnonymous(async () => {
    for (const line of lines) {
      const added = await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode,
        itemId: line.itemId,
        quantity: line.quantity,
        addOnIds: line.addOnIds
      })
      expectData(added)
    }
    return createOrderAction({
      restaurantId: ws.restaurant.id,
      tableCode,
      customerName: 'Guest',
      customerPhone: '9876543210'
    })
  })
}

async function orderDetail(ws: Workspace, orderId: string) {
  const detail = await asUser(ws.staff, () =>
    getOrderByIdAction({ orderId, restaurantId: ws.restaurant.id })
  )
  expectData(detail)
  return detail.data
}

describe('order totals at the currency scale', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('USD guest checkout: 9.99 at 8.25% stores 0.82 tax and a per-rate row', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: restaurants.US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    await taxItem(ws, ops.menuItem.id, {
      name: 'Sales',
      includedInPrice: false,
      rates: [{ name: 'Sales', rate: 8.25 }]
    })

    const order = await guestCheckout(ws, ops.table.code, [
      { itemId: ops.menuItem.id, quantity: 1 }
    ])
    expectData(order)
    const detail = await orderDetail(ws, order.data.id)

    const [line] = detail.items
    expectMoney(line!.subtotal, '9.99', 2)
    expectMoney(line!.totalTax, '0.82', 2)
    expectMoney(line!.total, '10.81', 2)
    expectMoney(detail.itemSubtotal, '9.99', 2)
    expectMoney(detail.totalTax, '0.82', 2)
    expectMoney(detail.total, '10.81', 2)
    expect(detail.taxRounding).toBe('line')
    expect(detail.roundingMode).toBe('half_up')

    expect(line!.taxRates).toHaveLength(1)
    expectMoney(line!.taxRates[0]!.amount, '0.82', 2)
    expectMoney(line!.taxRates[0]!.taxable, '9.99', 2)
  })

  test('INR inclusive CGST + SGST on 100 keeps the sticker price and equal halves', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: restaurants.IN })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    await taxItem(ws, ops.menuItem.id, {
      name: 'GST 5%',
      includedInPrice: true,
      rates: [
        { name: 'CGST', rate: 2.5 },
        { name: 'SGST', rate: 2.5 }
      ]
    })

    const order = await guestCheckout(ws, ops.table.code, [
      { itemId: ops.menuItem.id, quantity: 1 }
    ])
    expectData(order)
    const detail = await orderDetail(ws, order.data.id)

    expectMoney(detail.total, '100.00', 2)
    expectMoney(detail.totalTax, '4.76', 2)
    expectMoney(detail.itemSubtotal, '95.24', 2)
    const amounts = detail.items[0]!.taxRates.map(r => r.amount).sort()
    expect(amounts.map(a => a.slice(0, 4))).toEqual(['2.38', '2.38'])
  })

  test('tax rows come back in the order the tax class defines', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: restaurants.IN })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    await taxItem(ws, ops.menuItem.id, {
      name: 'GST 5%',
      includedInPrice: true,
      rates: [
        { name: 'CGST', rate: 2.5 },
        { name: 'SGST', rate: 2.5 }
      ]
    })

    const order = await guestCheckout(ws, ops.table.code, [
      { itemId: ops.menuItem.id, quantity: 1 }
    ])
    expectData(order)
    const detail = await orderDetail(ws, order.data.id)

    // The order detail page prints these as it receives them, so the query has
    // to name the order rather than take whatever Postgres returns.
    const rates = detail.items[0]!.taxRates
    expect(rates.map(rate => rate.name)).toEqual(['CGST', 'SGST'])
    expect(rates.map(rate => rate.sortOrder)).toEqual([0, 1])
  })

  test('KWD staff order with an add-on keeps three decimals on every row', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: restaurants.KW })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '1.250' })
    const [group] = await fx.addOnGroups(ops.menuItem.id, [
      { name: 'Extras', options: [{ name: 'Saffron', price: '0.125' }] }
    ])
    await taxItem(ws, ops.menuItem.id, {
      name: 'VAT',
      includedInPrice: false,
      rates: [{ name: 'VAT', rate: 5 }]
    })

    const order = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        items: [
          {
            menuItemId: ops.menuItem.id,
            quantity: 2,
            addOnIds: [group!.options[0]!.id]
          }
        ]
      })
    )
    expectData(order)
    const detail = await orderDetail(ws, order.data.id)
    const [line] = detail.items

    expectMoney(line!.unitPrice, '1.375', 3)
    expectMoney(line!.subtotal, '2.750', 3)
    expectMoney(line!.totalTax, '0.138', 3)
    expectMoney(line!.total, '2.888', 3)
    expectMoney(detail.total, '2.888', 3)
    expectMoney(line!.addOns[0]!.unitPrice, '0.125', 3)
  })

  test('JPY staff order has no decimals anywhere', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: restaurants.JP })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '1234' })
    await taxItem(ws, ops.menuItem.id, {
      name: 'Consumption tax',
      includedInPrice: false,
      rates: [{ name: 'Consumption tax', rate: 10 }]
    })

    const order = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        items: [{ menuItemId: ops.menuItem.id, quantity: 1 }]
      })
    )
    expectData(order)
    const detail = await orderDetail(ws, order.data.id)

    expectMoney(detail.itemSubtotal, '1234', 0)
    expectMoney(detail.totalTax, '123', 0)
    expectMoney(detail.total, '1357', 0)
    expect(detail.taxRounding).toBe('invoice')
    expect(detail.roundingMode).toBe('down')
  })

  test('add-ons sum exactly and are snapshotted with their own prices', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: restaurants.US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    const [group] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Extras',
        maxSelections: 3,
        options: [
          { name: 'Cheese', price: '0.50' },
          { name: 'Olives', price: '0.25' },
          { name: 'Napkin', price: '0.00' }
        ]
      }
    ])
    await taxItem(ws, ops.menuItem.id, {
      name: 'Sales',
      includedInPrice: false,
      rates: [{ name: 'Sales', rate: 8.25 }]
    })
    const ids = group!.options.map(o => o.id)

    const order = await guestCheckout(ws, ops.table.code, [
      { itemId: ops.menuItem.id, quantity: 3, addOnIds: ids }
    ])
    expectData(order)
    const detail = await orderDetail(ws, order.data.id)
    const [line] = detail.items

    expectMoney(line!.unitPrice, '10.74', 2)
    expectMoney(line!.subtotal, '32.22', 2)
    expectMoney(line!.totalTax, '2.66', 2)
    expectMoney(line!.total, '34.88', 2)
    const addOnRows = await db.query.salesOrderItemAddOnsTable.findMany({
      where: eq(salesOrderItemAddOnsTable.salesOrderItemId, line!.id)
    })
    expect(addOnRows.map(r => r.unitPrice.slice(0, 4)).sort()).toEqual([
      '0.00',
      '0.25',
      '0.50'
    ])
  })

  test('three add-ons of 0.10, 0.20, and 0.70 add up to exactly 1.00 in the cart', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: restaurants.US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '1.00' })
    const [group] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Extras',
        maxSelections: 3,
        options: [
          { name: 'A', price: '0.10' },
          { name: 'B', price: '0.20' },
          { name: 'C', price: '0.70' }
        ]
      }
    ])

    const cart = await asAnonymous(async () => {
      const added = await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1,
        addOnIds: group!.options.map(o => o.id)
      })
      expectData(added)
      return getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
    })
    expectData(cart)
    expect(cart.data![0]!.priceWithAddOns).toBe('2.00')
    expect(cart.data![0]!.price).toBe('1.00')
  })

  test('an add-on price below the currency scale blocks checkout instead of rounding', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: restaurants.US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    const [group] = await fx.addOnGroups(ops.menuItem.id, [
      { name: 'Extras', options: [{ name: 'Odd', price: '0.10' }] }
    ])
    const optionId = group!.options[0]!.id

    // The price turns sub-scale after the guest added the item, so the cart
    // read flags the line. Checkout drops it instead of rounding it into an order.
    const order = await asAnonymous(async () => {
      const added = await addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1,
        addOnIds: [optionId]
      })
      expectData(added)
      await db
        .update(menuItemAddOnsTable)
        .set({ price: '0.125' })
        .where(eq(menuItemAddOnsTable.id, optionId))
      const cart = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(cart)
      expect(cart.data![0]!.error).toBe(true)
      const placed = await createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Guest',
        customerPhone: '9876543210'
      })
      const after = await getCartItems({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code
      })
      expectData(after)
      expect(after.data).toEqual([])
      return placed
    })
    expectServerError(order, 'empty')

    // A fresh add fails at once with the specific reason.
    const added = await asAnonymous(() =>
      addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1,
        addOnIds: [optionId]
      })
    )
    expectServerError(added, 'does not fit this currency')
  })

  test('two sub-scale add-ons that sum to a clean price still block checkout', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: restaurants.US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    const [group] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Extras',
        maxSelections: 2,
        options: [
          { name: 'A', price: '0.10' },
          { name: 'B', price: '0.10' }
        ]
      }
    ])
    // 0.125 + 0.125 = 0.25, a unit price the engine would accept.
    await db
      .update(menuItemAddOnsTable)
      .set({ price: '0.125' })
      .where(eq(menuItemAddOnsTable.groupId, group!.id))
    const addOnIds = group!.options.map(o => o.id)

    const added = await asAnonymous(() =>
      addToCart({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        itemId: ops.menuItem.id,
        quantity: 1,
        addOnIds
      })
    )
    expectServerError(added, 'does not fit this currency')

    const staffOrder = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        items: [{ menuItemId: ops.menuItem.id, quantity: 1, addOnIds }]
      })
    )
    expectServerError(staffOrder, 'does not fit this currency')
    const addOnRows = await db.query.salesOrderItemAddOnsTable.findMany({
      where: eq(salesOrderItemAddOnsTable.addOnId, addOnIds[0]!)
    })
    expect(addOnRows).toHaveLength(0)
  })

  test('editing a quantity recomputes tax rows and header through the engine', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: restaurants.US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    await taxItem(ws, ops.menuItem.id, {
      name: 'Sales',
      includedInPrice: false,
      rates: [{ name: 'Sales', rate: 8.25 }]
    })
    const order = await guestCheckout(ws, ops.table.code, [
      { itemId: ops.menuItem.id, quantity: 1 }
    ])
    expectData(order)
    const before = await orderDetail(ws, order.data.id)
    const lineId = before.items[0]!.id

    const edit = () =>
      asUser(ws.staff, () =>
        updateOrderItemsAction({
          orderId: order.data.id,
          restaurantId: ws.restaurant.id,
          items: [{ id: lineId, quantity: 4 }]
        })
      )
    expectData(await edit())
    const after = await orderDetail(ws, order.data.id)
    expectMoney(after.items[0]!.subtotal, '39.96', 2)
    expectMoney(after.items[0]!.totalTax, '3.30', 2)
    expectMoney(after.total, '43.26', 2)
    const rateRows = await db.query.salesOrderItemTaxRatesTable.findMany({
      where: eq(salesOrderItemTaxRatesTable.salesOrderItemId, lineId)
    })
    expect(rateRows).toHaveLength(1)
    expectMoney(rateRows[0]!.amount, '3.30', 2)
    expectMoney(rateRows[0]!.taxable, '39.96', 2)

    // Idempotent: the same edit again writes the same strings.
    expectData(await edit())
    const again = await orderDetail(ws, order.data.id)
    expect(again.total).toBe(after.total)
    expect(again.items[0]!.totalTax).toBe(after.items[0]!.totalTax)
  })

  test('under the invoice policy an edit rounds the header once per rate', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { ...restaurants.US, taxRounding: 'invoice' }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    await taxItem(ws, ops.menuItem.id, {
      name: 'Sales',
      includedInPrice: false,
      rates: [{ name: 'Sales', rate: 8.25 }]
    })
    const order = await guestCheckout(ws, ops.table.code, [
      { itemId: ops.menuItem.id, quantity: 1 }
    ])
    expectData(order)
    const before = await orderDetail(ws, order.data.id)

    expectData(
      await asUser(ws.staff, () =>
        updateOrderItemsAction({
          orderId: order.data.id,
          restaurantId: ws.restaurant.id,
          items: [{ id: before.items[0]!.id, quantity: 3 }]
        })
      )
    )
    const after = await orderDetail(ws, order.data.id)
    // 3 x 0.824175 = 2.472525, rounded once.
    expectMoney(after.totalTax, '2.47', 2)
    expectMoney(after.total, '32.44', 2)
  })

  test('an order keeps the rounding policy it was created with', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { ...restaurants.US, taxRounding: 'line' }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    await taxItem(ws, ops.menuItem.id, {
      name: 'Sales',
      includedInPrice: false,
      rates: [{ name: 'Sales', rate: 8.25 }]
    })
    const order = await guestCheckout(ws, ops.table.code, [
      { itemId: ops.menuItem.id, quantity: 1 }
    ])
    expectData(order)

    await db
      .update(restaurantsTable)
      .set({ taxRounding: 'invoice', roundingMode: 'down' })
      .where(eq(restaurantsTable.id, ws.restaurant.id))

    const before = await orderDetail(ws, order.data.id)
    expectData(
      await asUser(ws.staff, () =>
        updateOrderItemsAction({
          orderId: order.data.id,
          restaurantId: ws.restaurant.id,
          items: [{ id: before.items[0]!.id, quantity: 3 }]
        })
      )
    )
    const after = await orderDetail(ws, order.data.id)
    expect(after.taxRounding).toBe('line')
    expect(after.roundingMode).toBe('half_up')
    // Line policy, half up: 3 x 9.99 = 29.97, tax 2.47 on the line.
    expectMoney(after.totalTax, '2.47', 2)
  })

  test('menu item prices must match the currency scale', async () => {
    const usd = await fx.workspace({ plan: 'pro', restaurant: restaurants.US })
    const jpy = await fx.workspace({ plan: 'pro', restaurant: restaurants.JP })
    const kwd = await fx.workspace({ plan: 'pro', restaurant: restaurants.KW })
    const base = {
      name: 'Item',
      type: 'veg' as const,
      status: 'draft' as const,
      isAvailable: true,
      isFeatured: false,
      sortOrder: 0,
      isTaxable: false,
      imageUrls: []
    }

    expectServerError(
      await asUser(usd.owner, () =>
        upsertMenuItemAction({
          ...base,
          restaurantId: usd.restaurant.id,
          price: '10.005'
        })
      ),
      'USD use up to 2 decimal places'
    )
    expectServerError(
      await asUser(jpy.owner, () =>
        upsertMenuItemAction({
          ...base,
          restaurantId: jpy.restaurant.id,
          price: '1.5'
        })
      ),
      'JPY have no decimal places'
    )
    expectData(
      await asUser(kwd.owner, () =>
        upsertMenuItemAction({
          ...base,
          restaurantId: kwd.restaurant.id,
          price: '1.250'
        })
      )
    )
    expectServerError(
      await asUser(kwd.owner, () =>
        upsertMenuItemAction({
          ...base,
          restaurantId: kwd.restaurant.id,
          price: '1.2505'
        })
      ),
      'KWD use up to 3'
    )
    expectValidationError(
      await asUser(usd.owner, () =>
        upsertMenuItemAction({
          ...base,
          restaurantId: usd.restaurant.id,
          price: '10.00',
          compareAtPrice: '9.5'
        })
      )
    )
    const stored = await db.query.menuItemsTable.findFirst({
      where: and(
        eq(menuItemsTable.restaurantId, kwd.restaurant.id),
        eq(menuItemsTable.name, 'Item')
      )
    })
    expectMoney(stored?.price, '1.250', 3)
  })

  test('tax class rates cannot add up past the ceiling', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    expectValidationError(
      await asUser(ws.owner, () =>
        upsertTaxClassAction({
          restaurantId: ws.restaurant.id,
          name: 'Too much',
          isDefault: false,
          includedInPrice: false,
          rates: [
            { name: 'A', rate: 60 },
            { name: 'B', rate: 50 }
          ]
        })
      )
    )
  })

  test('tax class rates that reach the ceiling exactly are accepted', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    // 30.10 + 33.95 + 35.95 is 100.00000000000001 as floats.
    expectData(
      await asUser(ws.owner, () =>
        upsertTaxClassAction({
          restaurantId: ws.restaurant.id,
          name: 'At the ceiling',
          isDefault: false,
          includedInPrice: false,
          rates: [
            { name: 'A', rate: 30.1 },
            { name: 'B', rate: 33.95 },
            { name: 'C', rate: 35.95 }
          ]
        })
      )
    )
  })
})
