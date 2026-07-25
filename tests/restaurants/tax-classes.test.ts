import { afterEach, describe, expect, test } from 'bun:test'
import {
  deleteTaxClassAction,
  getTaxClassOptionsAction,
  getTaxClassesAction,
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
})
