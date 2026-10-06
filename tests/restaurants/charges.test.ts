import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import {
  deleteChargeAction,
  getChargesAction,
  getOrderableChargesAction,
  upsertChargeAction
} from '~/app/(app)/actions/charges'
import {
  deleteTaxClassAction,
  upsertTaxClassAction
} from '~/app/(app)/actions/tax-classes'
import { db } from '~/db'
import {
  restaurantChargesTable,
  salesOrderChargesTable,
  taxClassesTable
} from '~/db/schema'
import { MAX_CHARGES_PER_RESTAURANT } from '~/lib/constants'
import { isForeignKeyViolation, isUniqueViolation } from '~/lib/errors'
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

const serviceCharge = (restaurantId: string) => ({
  restaurantId,
  name: 'Service charge',
  type: 'percentage' as const,
  value: '10',
  apply: 'before_tax' as const,
  autoApplyQr: true,
  autoApplyStaff: true,
  isActive: true,
  sortOrder: 0
})

async function taxClass(ws: Workspace, name = 'GST 5%') {
  const result = await asUser(ws.owner, () =>
    upsertTaxClassAction({
      restaurantId: ws.restaurant.id,
      name,
      isDefault: false,
      includedInPrice: false,
      isActive: true,
      rates: [
        { name: 'CGST', rate: 2.5 },
        { name: 'SGST', rate: 2.5 }
      ]
    })
  )
  expectData(result)
  return result.data
}

describe('charge registry', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('owners and admins manage charges; staff can only read them', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const created = await asUser(ws.owner, () =>
      upsertChargeAction(serviceCharge(ws.restaurant.id))
    )
    expectData(created)
    expectMoney(created.data.value, '10.0000', 4)

    const edited = await asUser(ws.admin, () =>
      upsertChargeAction({
        ...serviceCharge(ws.restaurant.id),
        id: created.data.id,
        value: '12.5'
      })
    )
    expectData(edited)
    expectMoney(edited.data.value, '12.5000', 4)

    for (const actor of [ws.staff]) {
      expectServerError(
        await asUser(actor, () =>
          upsertChargeAction(serviceCharge(ws.restaurant.id))
        )
      )
      expectServerError(
        await asUser(actor, () =>
          deleteChargeAction({
            id: created.data.id,
            restaurantId: ws.restaurant.id
          })
        )
      )
    }

    const listed = await asUser(ws.staff, () =>
      getChargesAction({ restaurantId: ws.restaurant.id })
    )
    expectData(listed)
    expect(listed.data[0].map(c => c.name)).toEqual(['Service charge'])

    const searched = await asUser(ws.staff, () =>
      getChargesAction({
        restaurantId: ws.restaurant.id,
        search: 'Service'
      })
    )
    expectData(searched)
    expect(searched.data[0].map(c => c.name)).toEqual(['Service charge'])

    const orderable = await asUser(ws.staff, () =>
      getOrderableChargesAction({ restaurantId: ws.restaurant.id })
    )
    expectData(orderable)
    expect(orderable.data).toHaveLength(1)

    expectData(
      await asUser(ws.admin, () =>
        deleteChargeAction({
          id: created.data.id,
          restaurantId: ws.restaurant.id
        })
      )
    )
  })

  test('outsiders and anonymous callers cannot read or change another restaurant', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })
    const created = await asUser(ws.owner, () =>
      upsertChargeAction(serviceCharge(ws.restaurant.id))
    )
    expectData(created)

    expectServerError(
      await asUser(other.owner, () =>
        getChargesAction({ restaurantId: ws.restaurant.id })
      )
    )
    expectServerError(
      await asAnonymous(() =>
        getOrderableChargesAction({ restaurantId: ws.restaurant.id })
      )
    )
    // An id from another restaurant, under the caller's own restaurant.
    expectServerError(
      await asUser(other.owner, () =>
        upsertChargeAction({
          ...serviceCharge(other.restaurant.id),
          id: created.data.id
        })
      ),
      'no longer exists'
    )
    expectServerError(
      await asUser(other.owner, () =>
        deleteChargeAction({
          id: created.data.id,
          restaurantId: other.restaurant.id
        })
      ),
      'no longer exists'
    )
    const stillThere = await db.query.restaurantChargesTable.findFirst({
      where: eq(restaurantChargesTable.id, created.data.id)
    })
    expectMoney(stillThere?.value, '10.0000', 4)
  })

  test('values: percentage ceiling, currency scale, and malformed text', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const kw = await fx.workspace({
      plan: 'pro',
      restaurant: {
        country: 'KW',
        currencyCode: 'KWD',
        postalCode: '13001',
        gstin: null,
        pan: null
      }
    })
    const jp = await fx.workspace({
      plan: 'pro',
      restaurant: {
        country: 'JP',
        currencyCode: 'JPY',
        postalCode: '100-0001',
        gstin: null,
        pan: null
      }
    })
    const flat = (restaurantId: string, value: string) => ({
      ...serviceCharge(restaurantId),
      name: `Fee ${value}`,
      type: 'flat' as const,
      value
    })

    for (const value of ['100.01', '250', 'abc', '-5', '1e2']) {
      expectValidationError(
        await asUser(ws.owner, () =>
          upsertChargeAction({ ...serviceCharge(ws.restaurant.id), value })
        )
      )
    }
    expectData(
      await asUser(ws.owner, () =>
        upsertChargeAction({ ...serviceCharge(ws.restaurant.id), value: '100' })
      )
    )

    expectServerError(
      await asUser(kw.owner, () =>
        upsertChargeAction(flat(kw.restaurant.id, '0.1255'))
      ),
      'KWD'
    )
    const kwd = await asUser(kw.owner, () =>
      upsertChargeAction(flat(kw.restaurant.id, '0.125'))
    )
    expectData(kwd)
    expectMoney(kwd.data.value, '0.1250', 4)

    expectServerError(
      await asUser(jp.owner, () =>
        upsertChargeAction(flat(jp.restaurant.id, '50.5'))
      ),
      'JPY'
    )
    expectData(
      await asUser(jp.owner, () =>
        upsertChargeAction(flat(jp.restaurant.id, '50'))
      )
    )
  })

  test('names are unique per restaurant, ignoring case', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })
    const first = await asUser(ws.owner, () =>
      upsertChargeAction(serviceCharge(ws.restaurant.id))
    )
    expectData(first)

    expectServerError(
      await asUser(ws.owner, () =>
        upsertChargeAction({
          ...serviceCharge(ws.restaurant.id),
          name: 'SERVICE CHARGE'
        })
      ),
      'already exists'
    )
    // Saving the same charge under its own name is not a duplicate.
    expectData(
      await asUser(ws.owner, () =>
        upsertChargeAction({
          ...serviceCharge(ws.restaurant.id),
          id: first.data.id
        })
      )
    )
    // The database holds the rule too, for saves that race past the check,
    // and the action recognises its error to show the readable message.
    let raced: unknown
    try {
      await db.insert(restaurantChargesTable).values({
        restaurantId: ws.restaurant.id,
        name: 'SERVICE CHARGE',
        type: 'flat',
        value: '1.00'
      })
    } catch (error) {
      raced = error
    }
    expect(isUniqueViolation(raced)).toBe(true)
    expect(isForeignKeyViolation(raced)).toBe(false)
    // Another restaurant can use the same name.
    expectData(
      await asUser(other.owner, () =>
        upsertChargeAction(serviceCharge(other.restaurant.id))
      )
    )
  })

  test(`a restaurant holds at most ${MAX_CHARGES_PER_RESTAURANT} charges`, async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await db.insert(restaurantChargesTable).values(
      Array.from({ length: MAX_CHARGES_PER_RESTAURANT }, (_, index) => ({
        restaurantId: ws.restaurant.id,
        name: `Charge ${index}`,
        type: 'flat' as const,
        value: '1.00'
      }))
    )
    expectServerError(
      await asUser(ws.owner, () =>
        upsertChargeAction(serviceCharge(ws.restaurant.id))
      ),
      `up to ${MAX_CHARGES_PER_RESTAURANT}`
    )
  })

  test('tax class must belong to the restaurant and be active when picked', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })
    const foreign = await taxClass(other)
    expectServerError(
      await asUser(ws.owner, () =>
        upsertChargeAction({
          ...serviceCharge(ws.restaurant.id),
          taxClassId: foreign.id
        })
      ),
      'tax class no longer exists'
    )

    const own = await taxClass(ws)
    const created = await asUser(ws.owner, () =>
      upsertChargeAction({
        ...serviceCharge(ws.restaurant.id),
        taxClassId: own.id
      })
    )
    expectData(created)

    await db
      .update(taxClassesTable)
      .set({ isActive: false })
      .where(eq(taxClassesTable.id, own.id))

    // A charge that already uses the class can still be saved.
    expectData(
      await asUser(ws.owner, () =>
        upsertChargeAction({
          ...serviceCharge(ws.restaurant.id),
          id: created.data.id,
          taxClassId: own.id,
          value: '11'
        })
      )
    )
    // A new charge cannot pick it.
    expectServerError(
      await asUser(ws.owner, () =>
        upsertChargeAction({
          ...serviceCharge(ws.restaurant.id),
          name: 'Packaging fee',
          taxClassId: own.id
        })
      ),
      'inactive'
    )
  })

  test('a tax class used by a charge or a charge snapshot cannot be deleted', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const used = await taxClass(ws, 'Service tax')
    const created = await asUser(ws.owner, () =>
      upsertChargeAction({
        ...serviceCharge(ws.restaurant.id),
        taxClassId: used.id
      })
    )
    expectData(created)

    expectServerError(
      await asUser(ws.owner, () =>
        deleteTaxClassAction({ id: used.id, restaurantId: ws.restaurant.id })
      ),
      '1 charge uses this tax class'
    )

    // A delete that races past the counts is refused by the database with an
    // error the action recognises.
    let refused: unknown
    try {
      await db.delete(taxClassesTable).where(eq(taxClassesTable.id, used.id))
    } catch (error) {
      refused = error
    }
    expect(isForeignKeyViolation(refused)).toBe(true)
    expect(isUniqueViolation(refused)).toBe(false)

    // Only an order's snapshot still names the class.
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      }
    })
    await db.insert(salesOrderChargesTable).values({
      salesOrderId: order.id,
      chargeId: created.data.id,
      sortOrder: 0,
      name: 'Service charge',
      type: 'percentage',
      value: '10',
      apply: 'before_tax',
      isTaxable: true,
      taxClassId: used.id,
      taxCalculationType: 'exclusive',
      amount: '10.00',
      subtotal: '10.00',
      totalTax: '0.50',
      total: '10.50'
    })
    expectData(
      await asUser(ws.owner, () =>
        deleteChargeAction({
          id: created.data.id,
          restaurantId: ws.restaurant.id
        })
      )
    )
    expectServerError(
      await asUser(ws.owner, () =>
        deleteTaxClassAction({ id: used.id, restaurantId: ws.restaurant.id })
      ),
      'Orders or invoices were taxed with this class'
    )

    // Deleting the registry charge left the order's copy, without its link.
    const snapshot = await db.query.salesOrderChargesTable.findFirst({
      where: eq(salesOrderChargesTable.salesOrderId, order.id)
    })
    expect(snapshot?.chargeId).toBeNull()
    expectMoney(snapshot?.amount, '10.00', 2)
  })

  test('the staff picker lists active charges in their sort order', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await db.insert(restaurantChargesTable).values([
      {
        restaurantId: ws.restaurant.id,
        name: 'Packaging fee',
        type: 'flat',
        value: '20.00',
        sortOrder: 2
      },
      {
        restaurantId: ws.restaurant.id,
        name: 'Service charge',
        type: 'percentage',
        value: '10',
        autoApplyStaff: true,
        sortOrder: 1
      },
      {
        restaurantId: ws.restaurant.id,
        name: 'Retired fee',
        type: 'flat',
        value: '5.00',
        isActive: false
      }
    ])
    const result = await asUser(ws.staff, () =>
      getOrderableChargesAction({ restaurantId: ws.restaurant.id })
    )
    expectData(result)
    expect(result.data.map(c => [c.name, c.autoApplyStaff])).toEqual([
      ['Service charge', true],
      ['Packaging fee', false]
    ])
  })
})
