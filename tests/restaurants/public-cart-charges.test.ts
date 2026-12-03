import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { upsertTaxClassAction } from '~/app/(app)/actions/tax-classes'
import { addToCart, getCartTotalsAction } from '~/app/(menu)/actions/cart'
import {
  createOrderAction,
  getRecentGuestOrdersAction
} from '~/app/(menu)/actions/order'
import { getRestaurantBySlugCached } from '~/app/(menu)/actions/restaurant'
import { db } from '~/db'
import {
  menuItemsTable,
  restaurantChargesTable,
  salesOrdersTable
} from '~/db/schema'
import { money } from '~/lib/money'
import {
  asAnonymous,
  asUser,
  expectData,
  expectMoney,
  Fixtures
} from '../helpers'

type Workspace = Awaited<ReturnType<Fixtures['workspace']>>

const US = {
  country: 'US',
  currencyCode: 'USD',
  postalCode: '10001',
  gstin: null,
  pan: null,
  taxRounding: 'invoice' as const,
  roundingMode: 'half_up' as const,
  enableOrdering: true
}

async function charges(ws: Workspace) {
  const taxClass = await asUser(ws.owner, () =>
    upsertTaxClassAction({
      restaurantId: ws.restaurant.id,
      name: 'Sales tax',
      isDefault: false,
      includedInPrice: false,
      isActive: true,
      rates: [{ name: 'Sales', rate: 8.25 }]
    })
  )
  expectData(taxClass)
  await db.insert(restaurantChargesTable).values([
    {
      restaurantId: ws.restaurant.id,
      name: 'Service charge',
      type: 'percentage',
      value: '12.5',
      taxClassId: taxClass.data.id,
      autoApplyQr: true,
      sortOrder: 0
    },
    {
      restaurantId: ws.restaurant.id,
      name: 'Packaging fee',
      type: 'flat',
      value: '1.50',
      autoApplyQr: true,
      sortOrder: 1
    },
    {
      restaurantId: ws.restaurant.id,
      name: 'Private dining fee',
      type: 'flat',
      value: '25.00',
      autoApplyStaff: true
    },
    {
      restaurantId: ws.restaurant.id,
      name: 'Retired fee',
      type: 'flat',
      value: '9.00',
      autoApplyQr: true,
      isActive: false
    }
  ])
  return taxClass.data
}

describe('charges guests see before ordering', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('the cart preview total is the total the order is placed at', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    const taxClass = await charges(ws)
    await db
      .update(menuItemsTable)
      .set({ isTaxable: true, taxClassId: taxClass.id })
      .where(eq(menuItemsTable.id, ops.menuItem.id))
    const [group] = await fx.addOnGroups(ops.menuItem.id, [
      {
        name: 'Extras',
        options: [{ name: 'Extra paneer', price: '1.25' }]
      }
    ])
    const cart = { restaurantId: ws.restaurant.id, tableCode: ops.table.code }

    await asAnonymous(async () => {
      expectData(
        await addToCart({
          ...cart,
          itemId: ops.menuItem.id,
          quantity: 3,
          addOnIds: [group!.options[0]!.id]
        })
      )

      const preview = await getCartTotalsAction(cart)
      expectData(preview)
      expect(preview.data).not.toBeNull()
      const totals = preview.data!
      expect(totals.items).toBe('33.72')
      // Stored decimals print differently per database driver, so compare
      // the numbers rather than the text.
      expect(
        totals.charges.map(c => [c.name, money(c.value).toString(), c.amount])
      ).toEqual([
        ['Service charge', '12.5', '4.22'],
        ['Packaging fee', '1.5', '1.50']
      ])

      const order = await createOrderAction({
        ...cart,
        customerName: 'Meera',
        customerPhone: '9876543210'
      })
      expectData(order)
      const placed = await db.query.salesOrdersTable.findFirst({
        where: eq(salesOrdersTable.id, order.data.id)
      })
      expectMoney(placed!.total, totals.total, 2)
      // Every figure the guest saw adds up to the total they are charged.
      expect(
        money(totals.items)
          .add(totals.charges[0]!.amount)
          .add(totals.charges[1]!.amount)
          .add(totals.tax)
          .toFixed(2)
      ).toBe(totals.total)

      // The guest's order history lists the charges it carried.
      const recent = await getRecentGuestOrdersAction(cart)
      expectData(recent)
      expect(recent.data[0]!.charges.map(c => c.name)).toEqual([
        'Service charge',
        'Packaging fee'
      ])
    })
  })

  test('another visitor gets no preview of a cart that is not theirs', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    await charges(ws)
    const cart = { restaurantId: ws.restaurant.id, tableCode: ops.table.code }

    await asAnonymous(async () => {
      expectData(
        await addToCart({ ...cart, itemId: ops.menuItem.id, quantity: 1 })
      )
    })
    await asAnonymous(async () => {
      const preview = await getCartTotalsAction(cart)
      expect(preview?.serverError).toBeUndefined()
      expect(preview?.data).toBeNull()
    })
  })

  test('menu prices that include tax stay as the menu shows them', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: {
        ...US,
        country: 'GB',
        currencyCode: 'GBP',
        postalCode: 'SW1A 1AA',
        timezone: 'Europe/London'
      }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '6.00' })
    const vat = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'VAT 20%',
        isDefault: false,
        includedInPrice: true,
        isActive: true,
        rates: [{ name: 'VAT', rate: 20 }]
      })
    )
    expectData(vat)
    await db
      .update(menuItemsTable)
      .set({ isTaxable: true, taxClassId: vat.data.id })
      .where(eq(menuItemsTable.id, ops.menuItem.id))
    await db.insert(restaurantChargesTable).values({
      restaurantId: ws.restaurant.id,
      name: 'Service charge',
      type: 'percentage',
      value: '12.5',
      apply: 'after_tax',
      taxClassId: vat.data.id,
      autoApplyQr: true
    })
    const cart = { restaurantId: ws.restaurant.id, tableCode: ops.table.code }

    await asAnonymous(async () => {
      expectData(
        await addToCart({ ...cart, itemId: ops.menuItem.id, quantity: 2 })
      )
      const preview = await getCartTotalsAction(cart)
      expectData(preview)
      // Two dishes at 6.00 read 12.00, not their 10.00 net, and the service
      // charge reads 1.50, not its 1.25 net. Nothing is added on top.
      expect(preview.data).toMatchObject({
        items: '12.00',
        charges: [{ name: 'Service charge', amount: '1.50' }],
        tax: '0.00',
        total: '13.50'
      })
    })
  })

  test('the public menu lists only active charges added to guest orders', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    await charges(ws)
    const result = await asAnonymous(() =>
      getRestaurantBySlugCached({ slug: ws.restaurant.slug })
    )
    expectData(result)
    expect(
      result.data!.charges.map(c => [c.name, c.type, money(c.value).toString()])
    ).toEqual([
      ['Service charge', 'percentage', '12.5'],
      ['Packaging fee', 'flat', '1.5']
    ])
  })
})
