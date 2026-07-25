import { afterEach, describe, expect, test } from 'bun:test'
import {
  deleteTaxClassAction,
  getTaxClassesAction,
  getTaxClassOptionsAction,
  upsertTaxClassAction
} from '~/app/(app)/actions/tax-classes'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  Fixtures
} from '../helpers'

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
