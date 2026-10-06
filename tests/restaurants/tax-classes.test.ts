import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { upsertMenuItemAction } from '~/app/(app)/actions/menu'
import {
  deleteTaxClassAction,
  getTaxClassesAction,
  getTaxClassOptionsAction,
  upsertTaxClassAction
} from '~/app/(app)/actions/tax-classes'
import { db } from '~/db'
import { menuItemsTable, salesOrderItemsTable } from '~/db/schema'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  expectValidationError,
  Fixtures
} from '../helpers'

const getMenuItemById = (id: string) =>
  db.query.menuItemsTable.findFirst({
    where: eq(menuItemsTable.id, id),
    columns: { isTaxable: true, taxClassId: true }
  })

describe('tax classes', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('owner can create, list, update, and delete tax class', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const created = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'GST 5%',
        description: 'Standard GST',
        isDefault: true,
        includedInPrice: false,
        rates: [
          { name: 'CGST', rate: 2.5 },
          { name: 'SGST', rate: 2.5 }
        ]
      })
    )
    expectData(created)
    expect(created.data.name).toBe('GST 5%')
    expect(created.data.isDefault).toBe(true)

    const list = await asUser(ws.staff, () =>
      getTaxClassesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(list)
    expect(list.data[0].some(t => t.name === 'GST 5%')).toBe(true)

    const searched = await asUser(ws.staff, () =>
      getTaxClassesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10,
        search: 'GST 5%'
      })
    )
    expectData(searched)
    expect(searched.data[0].every(t => t.name.includes('GST 5%'))).toBe(true)

    const options = await asUser(ws.staff, () =>
      getTaxClassOptionsAction(ws.restaurant.id)
    )
    expectData(options)
    expect(options.data.some(o => o.id === created.data.id)).toBe(true)

    const updated = await asUser(ws.admin, () =>
      upsertTaxClassAction({
        id: created.data.id,
        restaurantId: ws.restaurant.id,
        name: 'GST 12%',
        isDefault: true,
        includedInPrice: true,
        rates: [{ name: 'IGST', rate: 12 }]
      })
    )
    expectData(updated)
    expect(updated.data.name).toBe('GST 12%')
    expect(updated.data.includedInPrice).toBe(true)

    const deleted = await asUser(ws.owner, () =>
      deleteTaxClassAction({
        id: created.data.id,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(deleted)
  })

  test('staff cannot create or delete tax classes', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.staff, () =>
        upsertTaxClassAction({
          restaurantId: ws.restaurant.id,
          name: 'Nope',
          isDefault: false,
          includedInPrice: false,
          rates: [{ name: 'Tax', rate: 5 }]
        })
      )
    )
  })

  test('non-member and anonymous cannot list tax classes', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(other.owner, () =>
        getTaxClassesAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      )
    )

    expectServerError(
      await asAnonymous(() =>
        getTaxClassesAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      )
    )
  })

  test('marking a tax class default unsets the previous default in the same transaction', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const first = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'Default A',
        isDefault: true,
        includedInPrice: false,
        rates: [{ name: 'A', rate: 5 }]
      })
    )
    expectData(first)

    const second = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'Default B',
        isDefault: true,
        includedInPrice: false,
        rates: [{ name: 'B', rate: 12 }]
      })
    )
    expectData(second)
    expect(second.data.isDefault).toBe(true)

    const list = await asUser(ws.owner, () =>
      getTaxClassesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20
      })
    )
    expectData(list)
    const defaults = list.data[0].filter(t => t.isDefault)
    expect(defaults).toHaveLength(1)
    expect(defaults[0]!.id).toBe(second.data.id)
    expect(defaults[0]!.rates).toHaveLength(1)
    expect(defaults[0]!.rates[0]!.name).toBe('B')

    // Rates are fully replaced on update (delete+insert inside transaction)
    const updated = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        id: second.data.id,
        restaurantId: ws.restaurant.id,
        name: 'Default B',
        isDefault: true,
        includedInPrice: false,
        rates: [
          { name: 'CGST', rate: 6 },
          { name: 'SGST', rate: 6 }
        ]
      })
    )
    expectData(updated)

    const after = await asUser(ws.owner, () =>
      getTaxClassesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20
      })
    )
    expectData(after)
    const row = after.data[0].find(t => t.id === second.data.id)!
    expect(row.rates.map(r => r.name).sort()).toEqual(['CGST', 'SGST'])
  })

  test('a tax class a menu item uses cannot be deleted', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    const tax = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'GST 5%',
        isDefault: true,
        includedInPrice: false,
        rates: [{ name: 'GST', rate: 5 }]
      })
    )
    expectData(tax)

    const item = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        restaurantId: ws.restaurant.id,
        name: 'Paneer Tikka',
        type: 'veg',
        status: 'active',
        categoryId: ops.category.id,
        price: '200',
        isAvailable: true,
        isTaxable: true,
        taxClassId: tax.data.id
      })
    )
    expectData(item)

    expectServerError(
      await asUser(ws.owner, () =>
        deleteTaxClassAction({
          id: tax.data.id,
          restaurantId: ws.restaurant.id
        })
      ),
      'menu item uses this tax class'
    )

    const stored = await getMenuItemById(item.data.id)
    expect(stored?.taxClassId).toBe(tax.data.id)
    expect(stored?.isTaxable).toBe(true)
  })

  test('a tax class an order was taxed with cannot be deleted', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    const tax = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'GST 12%',
        isDefault: false,
        includedInPrice: false,
        rates: [{ name: 'IGST', rate: 12 }]
      })
    )
    expectData(tax)

    const order = await fx.seedOrder(ws.restaurant, { menuItem: ops.menuItem })
    await db
      .update(salesOrderItemsTable)
      .set({ isTaxable: true, taxClassId: tax.data.id })
      .where(eq(salesOrderItemsTable.salesOrderId, order.id))

    expectServerError(
      await asUser(ws.owner, () =>
        deleteTaxClassAction({
          id: tax.data.id,
          restaurantId: ws.restaurant.id
        })
      ),
      'cannot be deleted'
    )
  })

  test('an in-use tax class can be deactivated and drops out of the default fallback', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    const tax = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'Legacy VAT',
        isDefault: true,
        includedInPrice: false,
        rates: [{ name: 'VAT', rate: 14.5 }]
      })
    )
    expectData(tax)

    const retired = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        id: tax.data.id,
        restaurantId: ws.restaurant.id,
        name: 'Legacy VAT',
        isDefault: false,
        includedInPrice: false,
        isActive: false,
        rates: [{ name: 'VAT', rate: 14.5 }]
      })
    )
    expectData(retired)
    expect(retired.data.isActive).toBe(false)

    const options = await asUser(ws.owner, () =>
      getTaxClassOptionsAction(ws.restaurant.id)
    )
    expectData(options)
    expect(options.data.find(o => o.id === tax.data.id)?.isActive).toBe(false)

    const item = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        restaurantId: ws.restaurant.id,
        name: 'Filter Coffee',
        type: 'veg',
        status: 'active',
        categoryId: ops.category.id,
        price: '60',
        isAvailable: true,
        isTaxable: true
      })
    )
    expectData(item)
    expect(item.data.taxClassId).toBeNull()
    expect(item.data.isTaxable).toBe(false)
  })

  test('a retired tax class keeps its items but takes no new ones', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    const tax = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'Legacy VAT',
        isDefault: false,
        includedInPrice: false,
        rates: [{ name: 'VAT', rate: 14.5 }]
      })
    )
    expectData(tax)

    const item = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        restaurantId: ws.restaurant.id,
        name: 'Masala Dosa',
        type: 'veg',
        status: 'active',
        categoryId: ops.category.id,
        price: '120',
        isAvailable: true,
        isTaxable: true,
        taxClassId: tax.data.id
      })
    )
    expectData(item)

    expectData(
      await asUser(ws.owner, () =>
        upsertTaxClassAction({
          id: tax.data.id,
          restaurantId: ws.restaurant.id,
          name: 'Legacy VAT',
          isDefault: false,
          includedInPrice: false,
          isActive: false,
          rates: [{ name: 'VAT', rate: 14.5 }]
        })
      )
    )

    const renamed = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        id: item.data.id,
        restaurantId: ws.restaurant.id,
        name: 'Masala Dosa (large)',
        type: 'veg',
        status: 'active',
        categoryId: ops.category.id,
        price: '150',
        isAvailable: true,
        isTaxable: true,
        taxClassId: tax.data.id
      })
    )
    expectData(renamed)
    expect(renamed.data.taxClassId).toBe(tax.data.id)

    expectServerError(
      await asUser(ws.owner, () =>
        upsertMenuItemAction({
          restaurantId: ws.restaurant.id,
          name: 'Idli',
          type: 'veg',
          status: 'active',
          categoryId: ops.category.id,
          price: '80',
          isAvailable: true,
          isTaxable: true,
          taxClassId: tax.data.id
        })
      ),
      'is inactive'
    )
  })

  test('an inactive tax class cannot be the default', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.owner, () =>
        upsertTaxClassAction({
          restaurantId: ws.restaurant.id,
          name: 'Contradiction',
          isDefault: true,
          includedInPrice: false,
          isActive: false,
          rates: [{ name: 'Tax', rate: 5 }]
        })
      ),
      'cannot be the default'
    )
  })

  test('rejects duplicate tax rate names in the same class', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        upsertTaxClassAction({
          restaurantId: ws.restaurant.id,
          name: 'Split GST',
          isDefault: false,
          includedInPrice: false,
          rates: [
            { name: 'GST', rate: 2.5 },
            { name: 'gst', rate: 2.5 }
          ]
        })
      )
    )
  })

  test('rejects tax rates above 100% before they reach the database', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    // 250 is a common typo for 25; without a ceiling it warps inclusive tax math
    expectValidationError(
      await asUser(ws.owner, () =>
        upsertTaxClassAction({
          restaurantId: ws.restaurant.id,
          name: 'Broken GST',
          isDefault: false,
          includedInPrice: true,
          rates: [{ name: 'CGST', rate: 250 }]
        })
      )
    )

    // decimal(10,4) hard max is 999999.9999; over that Postgres overflows
    expectValidationError(
      await asUser(ws.owner, () =>
        upsertTaxClassAction({
          restaurantId: ws.restaurant.id,
          name: 'Overflow GST',
          isDefault: false,
          includedInPrice: false,
          rates: [{ name: 'Tax', rate: 1_000_000 }]
        })
      )
    )
  })
})

describe('tax classes security (IDOR)', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('IDOR: cannot update or delete foreign tax class with own restaurantId', async () => {
    const victim = await fx.workspace({ plan: 'pro' })
    const attacker = await fx.workspace({ plan: 'pro' })

    const tax = await asUser(victim.owner, () =>
      upsertTaxClassAction({
        restaurantId: victim.restaurant.id,
        name: 'Victim GST',
        isDefault: false,
        includedInPrice: false,
        rates: [{ name: 'GST', rate: 5 }]
      })
    )
    expectData(tax)

    expectServerError(
      await asUser(attacker.owner, () =>
        upsertTaxClassAction({
          id: tax.data.id,
          restaurantId: attacker.restaurant.id,
          name: 'Hijacked',
          isDefault: false,
          includedInPrice: false,
          rates: [{ name: 'X', rate: 99 }]
        })
      ),
      'Failed to save'
    )
    expectServerError(
      await asUser(attacker.owner, () =>
        deleteTaxClassAction({
          id: tax.data.id,
          restaurantId: attacker.restaurant.id
        })
      ),
      'not found'
    )

    const list = await asUser(victim.staff, () =>
      getTaxClassesAction({
        restaurantId: victim.restaurant.id,
        page: 1,
        limit: 20
      })
    )
    expectData(list)
    expect(
      list.data[0].some(t => t.id === tax.data.id && t.name === 'Victim GST')
    ).toBe(true)
  })
})

describe('tax class validation', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('empty rates array is rejected by the schema', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        upsertTaxClassAction({
          restaurantId: ws.restaurant.id,
          name: 'No Rates',
          isDefault: false,
          includedInPrice: false,
          rates: []
        })
      )
    )
  })

  test('negative and over-100 rates are rejected', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        upsertTaxClassAction({
          restaurantId: ws.restaurant.id,
          name: 'Neg',
          isDefault: false,
          includedInPrice: false,
          rates: [{ name: 'X', rate: -1 }]
        })
      )
    )
    expectValidationError(
      await asUser(ws.owner, () =>
        upsertTaxClassAction({
          restaurantId: ws.restaurant.id,
          name: 'Huge',
          isDefault: false,
          includedInPrice: false,
          rates: [{ name: 'X', rate: 100.01 }]
        })
      )
    )
  })

  test('unused tax class can be deleted; missing id fails', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const created = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'Disposable',
        isDefault: false,
        includedInPrice: false,
        rates: [{ name: 'T', rate: 1 }]
      })
    )
    expectData(created)

    expectData(
      await asUser(ws.owner, () =>
        deleteTaxClassAction({
          id: created.data.id,
          restaurantId: ws.restaurant.id
        })
      )
    )

    const list = await asUser(ws.staff, () =>
      getTaxClassesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 50
      })
    )
    expectData(list)
    expect(list.data[0].some(t => t.id === created.data.id)).toBe(false)

    expectServerError(
      await asUser(ws.owner, () =>
        deleteTaxClassAction({
          id: 'tax_class_missing',
          restaurantId: ws.restaurant.id
        })
      ),
      'not found'
    )
  })
})
