import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { createInvoiceFromOrdersAction } from '~/app/(app)/actions/invoices'
import { createSessionOrderAction } from '~/app/(app)/actions/live-sessions'
import {
  getOrderByIdAction,
  updateOrderItemsAction,
  updateOrderStatusAction
} from '~/app/(app)/actions/orders'
import { upsertTaxClassAction } from '~/app/(app)/actions/tax-classes'
import { addToCart } from '~/app/(menu)/actions/cart'
import { createOrderAction } from '~/app/(menu)/actions/order'
import { db } from '~/db'
import {
  menuItemsTable,
  restaurantChargesTable,
  restaurantsTable,
  salesOrderChargesTable,
  salesOrdersTable,
  taxClassesTable
} from '~/db/schema'
import {
  asAnonymous,
  asUser,
  expectData,
  expectMoney,
  expectServerError,
  Fixtures
} from '../helpers'

type Workspace = Awaited<ReturnType<Fixtures['workspace']>>

const IN = {
  country: 'IN',
  currencyCode: 'INR',
  taxRounding: 'line' as const,
  roundingMode: 'half_up' as const,
  enableOrdering: true
}

/** A GST 5% class (CGST 2.5 + SGST 2.5), exclusive, attached to nothing. */
async function gstClass(ws: Workspace) {
  const result = await asUser(ws.owner, () =>
    upsertTaxClassAction({
      restaurantId: ws.restaurant.id,
      name: 'GST 5%',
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

async function addCharge(
  ws: Workspace,
  values: Partial<typeof restaurantChargesTable.$inferInsert> & { name: string }
) {
  const [row] = await db
    .insert(restaurantChargesTable)
    .values({
      restaurantId: ws.restaurant.id,
      type: 'percentage',
      value: '10',
      ...values
    })
    .returning()
  return row!
}

async function detail(ws: Workspace, orderId: string) {
  const result = await asUser(ws.staff, () =>
    getOrderByIdAction({ orderId, restaurantId: ws.restaurant.id })
  )
  expectData(result)
  return result.data
}

async function staffOrder(
  ws: Workspace,
  ops: Awaited<ReturnType<Fixtures['ops']>>,
  input: { quantity?: number; chargeIds?: string[] } = {}
) {
  return asUser(ws.staff, () =>
    createSessionOrderAction({
      restaurantId: ws.restaurant.id,
      sessionId: ops.session.id,
      items: [{ menuItemId: ops.menuItem.id, quantity: input.quantity ?? 1 }],
      chargeIds: input.chargeIds
    })
  )
}

const edit = (
  ws: Workspace,
  orderId: string,
  items: { id: string; quantity: number }[],
  chargeIds?: string[]
) =>
  asUser(ws.staff, () =>
    updateOrderItemsAction({
      orderId,
      restaurantId: ws.restaurant.id,
      items,
      chargeIds
    })
  )

describe('charges on orders', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('a guest order carries the QR charges only, taxed and in the header', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: IN })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '150.00' })
    const gst = await gstClass(ws)
    await db
      .update(menuItemsTable)
      .set({ isTaxable: true, taxClassId: gst.id })
      .where(eq(menuItemsTable.id, ops.menuItem.id))

    await addCharge(ws, {
      name: 'Service charge',
      taxClassId: gst.id,
      autoApplyQr: true
    })
    await addCharge(ws, {
      name: 'Delivery fee',
      type: 'flat',
      value: '50.00',
      autoApplyStaff: true
    })

    const order = await asAnonymous(async () => {
      expectData(
        await addToCart({
          restaurantId: ws.restaurant.id,
          tableCode: ops.table.code,
          itemId: ops.menuItem.id,
          quantity: 2
        })
      )
      return createOrderAction({
        restaurantId: ws.restaurant.id,
        tableCode: ops.table.code,
        customerName: 'Asha',
        customerPhone: '9876543210'
      })
    })
    expectData(order)

    const placed = await detail(ws, order.data.id)
    expect(placed.charges.map(c => c.name)).toEqual(['Service charge'])
    const [charge] = placed.charges
    expectMoney(charge!.amount, '30.00', 2)
    expectMoney(charge!.totalTax, '1.50', 2)
    expectMoney(charge!.total, '31.50', 2)
    expect(charge!.taxRates.map(r => r.name)).toEqual(['CGST', 'SGST'])
    for (const rate of charge!.taxRates) expectMoney(rate.amount, '0.75', 2)

    expectMoney(placed.itemSubtotal, '300.00', 2)
    expectMoney(placed.itemTotalTax, '15.00', 2)
    expectMoney(placed.chargeSubtotal, '30.00', 2)
    expectMoney(placed.chargeTotalTax, '1.50', 2)
    expectMoney(placed.subTotal, '330.00', 2)
    expectMoney(placed.totalTax, '16.50', 2)
    expectMoney(placed.total, '346.50', 2)
  })

  test('staff orders: defaults when omitted, none when empty, exactly what is picked', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: IN })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const service = await addCharge(ws, {
      name: 'Service charge',
      autoApplyStaff: true,
      sortOrder: 1
    })
    const packaging = await addCharge(ws, {
      name: 'Packaging fee',
      type: 'flat',
      value: '20.00',
      sortOrder: 2
    })

    const defaults = await staffOrder(ws, ops)
    expectData(defaults)
    expect(
      (await detail(ws, defaults.data.id)).charges.map(c => c.name)
    ).toEqual(['Service charge'])

    const none = await staffOrder(ws, ops, { chargeIds: [] })
    expectData(none)
    const bare = await detail(ws, none.data.id)
    expect(bare.charges).toEqual([])
    expectMoney(bare.total, '100.00', 2)

    const picked = await staffOrder(ws, ops, {
      chargeIds: [packaging.id, service.id, packaging.id]
    })
    expectData(picked)
    const both = await detail(ws, picked.data.id)
    // Registry order, and a repeated id applies once.
    expect(both.charges.map(c => c.name)).toEqual([
      'Service charge',
      'Packaging fee'
    ])
    expectMoney(both.total, '130.00', 2)
  })

  test('an inactive, foreign, or unknown charge fails the staff order and writes nothing', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: IN })
    const other = await fx.workspace({ plan: 'pro', restaurant: IN })
    const ops = await fx.ops(ws.restaurant)
    const retired = await addCharge(ws, { name: 'Retired', isActive: false })
    const foreign = await addCharge(other, { name: 'Theirs' })

    for (const id of [retired.id, foreign.id, 'restaurant_charge_nope']) {
      expectServerError(
        await staffOrder(ws, ops, { chargeIds: [id] }),
        'no longer available'
      )
    }
    const orders = await db.query.salesOrdersTable.findMany({
      where: eq(salesOrdersTable.restaurantId, ws.restaurant.id)
    })
    expect(orders).toHaveLength(0)
  })

  test('a quantity edit reprices a percentage from its snapshot and leaves a flat charge alone', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: IN })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const service = await addCharge(ws, { name: 'Service charge' })
    const packaging = await addCharge(ws, {
      name: 'Packaging fee',
      type: 'flat',
      value: '20.00',
      sortOrder: 1
    })
    const order = await staffOrder(ws, ops, {
      chargeIds: [service.id, packaging.id]
    })
    expectData(order)
    const before = await detail(ws, order.data.id)
    const serviceRowId = before.charges[0]!.id

    // The registry changes after the order was placed.
    await db
      .update(restaurantChargesTable)
      .set({ value: '50' })
      .where(eq(restaurantChargesTable.id, service.id))

    expectData(
      await edit(ws, order.data.id, [{ id: before.items[0]!.id, quantity: 3 }])
    )
    const after = await detail(ws, order.data.id)
    expect(after.charges.map(c => c.name)).toEqual([
      'Service charge',
      'Packaging fee'
    ])
    expectMoney(after.charges[0]!.amount, '30.00', 2)
    expectMoney(after.charges[1]!.amount, '20.00', 2)
    // Updated in place, so an invoice link to the row would survive.
    expect(after.charges[0]!.id).toBe(serviceRowId)
    expectMoney(after.chargeSubtotal, '50.00', 2)
    expectMoney(after.total, '350.00', 2)
  })

  test('an edit adds, removes, and replaces charges', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: IN })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const service = await addCharge(ws, { name: 'Service charge' })
    const packaging = await addCharge(ws, {
      name: 'Packaging fee',
      type: 'flat',
      value: '20.00',
      sortOrder: 1
    })
    const order = await staffOrder(ws, ops, { chargeIds: [] })
    expectData(order)
    const lines = (await detail(ws, order.data.id)).items.map(item => ({
      id: item.id,
      quantity: item.quantity
    }))

    expectData(await edit(ws, order.data.id, lines, [service.id]))
    let current = await detail(ws, order.data.id)
    expect(current.charges.map(c => c.name)).toEqual(['Service charge'])
    expectMoney(current.total, '110.00', 2)

    expectData(await edit(ws, order.data.id, lines, [packaging.id]))
    current = await detail(ws, order.data.id)
    expect(current.charges.map(c => c.name)).toEqual(['Packaging fee'])
    expectMoney(current.total, '120.00', 2)

    expectData(await edit(ws, order.data.id, lines, []))
    current = await detail(ws, order.data.id)
    expect(current.charges).toEqual([])
    expectMoney(current.chargeSubtotal, '0.00', 2)
    expectMoney(current.total, '100.00', 2)

    const remaining = await db.query.salesOrderChargesTable.findMany({
      where: eq(salesOrderChargesTable.salesOrderId, order.data.id)
    })
    expect(remaining).toEqual([])
  })

  test('a charge turned off or deleted after it was applied can be kept on the order', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: IN })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const service = await addCharge(ws, { name: 'Service charge' })
    const packaging = await addCharge(ws, {
      name: 'Packaging fee',
      type: 'flat',
      value: '20.00',
      sortOrder: 1
    })
    const order = await staffOrder(ws, ops, {
      chargeIds: [service.id, packaging.id]
    })
    expectData(order)
    const placed = await detail(ws, order.data.id)
    const lines = placed.items.map(item => ({
      id: item.id,
      quantity: item.quantity
    }))
    const packagingRowId = placed.charges[1]!.id

    await db
      .update(restaurantChargesTable)
      .set({ isActive: false })
      .where(eq(restaurantChargesTable.id, service.id))
    await db
      .delete(restaurantChargesTable)
      .where(eq(restaurantChargesTable.id, packaging.id))

    // The deleted charge is named by the order's own row id.
    expectData(
      await edit(ws, order.data.id, lines, [service.id, packagingRowId])
    )
    const kept = await detail(ws, order.data.id)
    expect(kept.charges.map(c => [c.name, c.chargeId])).toEqual([
      ['Service charge', service.id],
      ['Packaging fee', null]
    ])
    expectMoney(kept.total, '130.00', 2)

    // Once dropped, the inactive charge cannot come back.
    expectData(await edit(ws, order.data.id, lines, [packagingRowId]))
    expectServerError(
      await edit(ws, order.data.id, lines, [packagingRowId, service.id]),
      'no longer available'
    )
  })

  test('an edit naming another restaurant charge, another order charge row, or nothing is refused', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: IN })
    const other = await fx.workspace({ plan: 'pro', restaurant: IN })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const otherOps = await fx.ops(other.restaurant, { menuPrice: '100.00' })
    const service = await addCharge(ws, { name: 'Service charge' })
    const theirs = await addCharge(other, { name: 'Service charge' })

    const theirOrder = await asUser(other.staff, () =>
      createSessionOrderAction({
        restaurantId: other.restaurant.id,
        sessionId: otherOps.session.id,
        items: [{ menuItemId: otherOps.menuItem.id, quantity: 1 }],
        chargeIds: [theirs.id]
      })
    )
    expectData(theirOrder)
    const theirRow = await db.query.salesOrderChargesTable.findFirst({
      where: eq(salesOrderChargesTable.salesOrderId, theirOrder.data.id)
    })

    const order = await staffOrder(ws, ops, { chargeIds: [service.id] })
    expectData(order)
    const placed = await detail(ws, order.data.id)
    const lines = placed.items.map(item => ({
      id: item.id,
      quantity: item.quantity
    }))

    for (const id of [theirs.id, theirRow!.id, 'restaurant_charge_nope']) {
      expectServerError(
        await edit(ws, order.data.id, lines, [service.id, id]),
        'no longer available'
      )
    }
    const after = await detail(ws, order.data.id)
    expect(after.charges.map(c => c.chargeId)).toEqual([service.id])
    expectMoney(after.total, '110.00', 2)
  })

  test('a tax class turned off after a charge used it still taxes new orders', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: IN })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const gst = await gstClass(ws)
    const service = await addCharge(ws, {
      name: 'Service charge',
      taxClassId: gst.id
    })
    await db
      .update(taxClassesTable)
      .set({ isActive: false })
      .where(eq(taxClassesTable.id, gst.id))

    const order = await staffOrder(ws, ops, { chargeIds: [service.id] })
    expectData(order)
    const placed = await detail(ws, order.data.id)
    // Inactive means staff cannot pick the class, not that it stops taxing.
    expectMoney(placed.chargeTotalTax, '0.50', 2)
    expectMoney(placed.total, '110.50', 2)
  })

  test('charges cannot change on a completed, cancelled, or invoiced order, or by an outsider', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: IN })
    const other = await fx.workspace({ plan: 'pro', restaurant: IN })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const service = await addCharge(ws, { name: 'Service charge' })

    const make = async () => {
      const order = await staffOrder(ws, ops, { chargeIds: [] })
      expectData(order)
      const placed = await detail(ws, order.data.id)
      return {
        id: order.data.id,
        lines: placed.items.map(item => ({
          id: item.id,
          quantity: item.quantity
        }))
      }
    }

    const outsider = await make()
    expectServerError(
      await asUser(other.owner, () =>
        updateOrderItemsAction({
          orderId: outsider.id,
          restaurantId: ws.restaurant.id,
          items: outsider.lines,
          chargeIds: [service.id]
        })
      )
    )

    const cancelled = await make()
    expectData(
      await asUser(ws.staff, () =>
        updateOrderStatusAction({
          orderId: cancelled.id,
          restaurantId: ws.restaurant.id,
          status: 'cancelled'
        })
      )
    )
    expectServerError(
      await edit(ws, cancelled.id, cancelled.lines, [service.id]),
      'cancelled'
    )

    const invoiced = await make()
    await db
      .update(salesOrdersTable)
      .set({ status: 'completed' })
      .where(eq(salesOrdersTable.id, invoiced.id))
    expectServerError(
      await edit(ws, invoiced.id, invoiced.lines, [service.id]),
      'completed'
    )
    expectData(
      await asUser(ws.staff, () =>
        createInvoiceFromOrdersAction({
          restaurantId: ws.restaurant.id,
          salesOrderIds: [invoiced.id],
          customer: { customerName: 'Guest' }
        })
      )
    )
    // Back to pending to reach the invoice guard rather than the status one.
    await db
      .update(salesOrdersTable)
      .set({ status: 'pending' })
      .where(eq(salesOrdersTable.id, invoiced.id))
    expectServerError(
      await edit(ws, invoiced.id, invoiced.lines, [service.id]),
      'active invoice'
    )

    for (const order of [outsider, cancelled, invoiced]) {
      const rows = await db.query.salesOrderChargesTable.findMany({
        where: eq(salesOrderChargesTable.salesOrderId, order.id)
      })
      expect(rows).toEqual([])
    }
  })

  test('an order keeps its rounding snapshot for charges', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: {
        country: 'US',
        currencyCode: 'USD',
        postalCode: '10001',
        gstin: null,
        pan: null,
        taxRounding: 'line',
        roundingMode: 'half_up'
      }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '8.95' })
    const service = await addCharge(ws, { name: 'Service charge' })
    const order = await staffOrder(ws, ops, { chargeIds: [service.id] })
    expectData(order)

    await db
      .update(restaurantsTable)
      .set({ taxRounding: 'invoice', roundingMode: 'down' })
      .where(eq(restaurantsTable.id, ws.restaurant.id))

    const placed = await detail(ws, order.data.id)
    expectData(
      await edit(ws, order.data.id, [{ id: placed.items[0]!.id, quantity: 1 }])
    )
    const after = await detail(ws, order.data.id)
    // 10% of 8.95 is 0.895: half up keeps 0.90, down would give 0.89.
    expectMoney(after.chargeSubtotal, '0.90', 2)
    expectMoney(after.total, '9.85', 2)
  })

  test('a JPY order keeps whole yen on every charge row', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: {
        country: 'JP',
        currencyCode: 'JPY',
        postalCode: '100-0001',
        gstin: null,
        pan: null,
        taxRounding: 'invoice',
        roundingMode: 'down'
      }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '1234' })
    const service = await addCharge(ws, { name: 'Service charge' })
    const order = await staffOrder(ws, ops, {
      quantity: 2,
      chargeIds: [service.id]
    })
    expectData(order)
    const placed = await detail(ws, order.data.id)
    expectMoney(placed.charges[0]!.amount, '246', 0)
    expectMoney(placed.chargeSubtotal, '246', 0)
    expectMoney(placed.total, '2714', 0)
  })
})
