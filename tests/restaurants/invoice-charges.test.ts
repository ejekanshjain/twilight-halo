import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import {
  closeTableSessionWithInvoiceAction,
  createInvoiceFromOrdersAction,
  getInvoiceByIdAction,
  previewInvoiceFromOrdersAction,
  previewSessionCloseAction,
  recordPaymentAction,
  voidInvoiceAction
} from '~/app/(app)/actions/invoices'
import { createSessionOrderAction } from '~/app/(app)/actions/live-sessions'
import {
  getOrderByIdAction,
  updateOrderItemsAction
} from '~/app/(app)/actions/orders'
import { upsertTaxClassAction } from '~/app/(app)/actions/tax-classes'
import { db } from '~/db'
import {
  invoiceChargesTable,
  invoiceTaxSummaryTable,
  restaurantChargesTable,
  restaurantsTable,
  salesOrderChargesTable,
  salesOrdersTable
} from '~/db/schema'
import {
  asUser,
  expectData,
  expectMoney,
  expectServerError,
  Fixtures
} from '../helpers'

type Workspace = Awaited<ReturnType<Fixtures['workspace']>>
type Ops = Awaited<ReturnType<Fixtures['ops']>>

const US = {
  country: 'US',
  currencyCode: 'USD',
  postalCode: '10001',
  gstin: null,
  pan: null,
  taxRounding: 'line' as const,
  roundingMode: 'half_up' as const
}

async function salesTaxClass(ws: Workspace, rate: number) {
  const result = await asUser(ws.owner, () =>
    upsertTaxClassAction({
      restaurantId: ws.restaurant.id,
      name: `Sales ${rate}%`,
      isDefault: false,
      includedInPrice: false,
      isActive: true,
      rates: [{ name: 'Sales', rate }]
    })
  )
  expectData(result)
  return result.data
}

async function addCharge(
  ws: Workspace,
  values: Partial<typeof restaurantChargesTable.$inferInsert> = {}
) {
  const [row] = await db
    .insert(restaurantChargesTable)
    .values({
      restaurantId: ws.restaurant.id,
      name: 'Service charge',
      type: 'percentage',
      value: '10',
      ...values
    })
    .returning()
  return row!
}

/** A completed staff order in the ops session carrying these charges. */
async function completedOrder(
  ws: Workspace,
  ops: Ops,
  chargeIds: string[],
  quantity = 1
) {
  const order = await asUser(ws.staff, () =>
    createSessionOrderAction({
      restaurantId: ws.restaurant.id,
      sessionId: ops.session.id,
      items: [{ menuItemId: ops.menuItem.id, quantity }],
      chargeIds
    })
  )
  expectData(order)
  await db
    .update(salesOrdersTable)
    .set({ status: 'completed' })
    .where(eq(salesOrdersTable.id, order.data.id))
  return order.data.id
}

async function invoiceFor(ws: Workspace, salesOrderIds: string[]) {
  const invoice = await asUser(ws.staff, () =>
    createInvoiceFromOrdersAction({
      restaurantId: ws.restaurant.id,
      salesOrderIds,
      customer: { customerName: 'Guest' }
    })
  )
  expectData(invoice)
  const detail = await asUser(ws.staff, () =>
    getInvoiceByIdAction({
      restaurantId: ws.restaurant.id,
      invoiceId: invoice.data.id
    })
  )
  expectData(detail)
  return detail.data
}

describe('charges on invoices', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('an invoice carries each order charge as the order worked it out', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '8.95' })
    const service = await addCharge(ws)

    const orderIds: string[] = []
    for (let i = 0; i < 3; i++) {
      orderIds.push(await completedOrder(ws, ops, [service.id]))
    }

    const preview = await asUser(ws.staff, () =>
      previewInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: orderIds
      })
    )
    expectData(preview)
    const close = await asUser(ws.staff, () =>
      previewSessionCloseAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id
      })
    )
    expectData(close)

    const invoice = await invoiceFor(ws, orderIds)
    // Each order took 10% of 8.95 as 0.90. Taking 10% of the combined 26.85
    // would give 2.69, which is not what the three orders charged.
    expectMoney(invoice.chargeSubtotal, '2.70', 2)
    expectMoney(invoice.subTotal, '29.55', 2)
    expectMoney(invoice.total, '29.55', 2)
    expect(invoice.charges).toHaveLength(3)

    // What staff saw before invoicing is what the invoice says.
    expect([preview.data.chargeSubtotal, preview.data.total]).toEqual([
      '2.70',
      '29.55'
    ])
    expect([
      close.data.estimatedChargeSubtotal,
      close.data.estimatedTotal
    ]).toEqual(['2.70', '29.55'])

    const orderCharges = await db.query.salesOrderChargesTable.findMany({
      where: eq(salesOrderChargesTable.chargeId, service.id)
    })
    expect(
      invoice.charges.map(c => [c.salesOrderId, c.salesOrderChargeId]).sort()
    ).toEqual(orderCharges.map(c => [c.salesOrderId, c.id]).sort())
  })

  test('under invoice rounding the tax on charges is rounded once per rate', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '8.95' })
    const sales = await salesTaxClass(ws, 8.25)
    const service = await addCharge(ws, { taxClassId: sales.id })

    const orderIds: string[] = []
    for (let i = 0; i < 3; i++) {
      orderIds.push(await completedOrder(ws, ops, [service.id]))
    }
    const order = await db.query.salesOrdersTable.findFirst({
      where: eq(salesOrdersTable.id, orderIds[0]!)
    })
    // 8.25% of 0.90 is 0.07425, rounded on the order to 0.07.
    expectMoney(order!.chargeTotalTax, '0.07', 2)

    await db
      .update(restaurantsTable)
      .set({ taxRounding: 'invoice' })
      .where(eq(restaurantsTable.id, ws.restaurant.id))

    const invoice = await invoiceFor(ws, orderIds)
    // 0.22275 rounded once, not three rounded 0.07s.
    expectMoney(invoice.chargeTotalTax, '0.22', 2)
    expectMoney(invoice.itemTotalTax, '0.00', 2)
    expectMoney(invoice.totalTax, '0.22', 2)
    expectMoney(invoice.total, '29.77', 2)

    const summary = await db.query.invoiceTaxSummaryTable.findMany({
      where: eq(invoiceTaxSummaryTable.invoiceId, invoice.id)
    })
    expect(summary).toHaveLength(1)
    expectMoney(summary[0]!.taxable, '2.70', 2)
    expectMoney(summary[0]!.amount, '0.22', 2)
  })

  test('closing a session invoices its orders with their charges', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '40.00' })
    const packaging = await addCharge(ws, {
      name: 'Packaging fee',
      type: 'flat',
      value: '1.50'
    })
    await completedOrder(ws, ops, [packaging.id])

    const closed = await asUser(ws.staff, () =>
      closeTableSessionWithInvoiceAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        customer: { customerName: 'Guest' }
      })
    )
    expectData(closed)
    expectMoney(closed.data.invoice!.total, '41.50', 2)
    const rows = await db.query.invoiceChargesTable.findMany({
      where: eq(invoiceChargesTable.invoiceId, closed.data.invoice!.id)
    })
    expect(rows.map(row => row.name)).toEqual(['Packaging fee'])
  })

  test('a voided invoice keeps its charges after the order is corrected', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '20.00' })
    const service = await addCharge(ws)
    const orderId = await completedOrder(ws, ops, [service.id])
    const invoice = await invoiceFor(ws, [orderId])
    expectMoney(invoice.total, '22.00', 2)

    expectData(
      await asUser(ws.owner, () =>
        voidInvoiceAction({
          restaurantId: ws.restaurant.id,
          invoiceId: invoice.id,
          voidReason: 'Guest declined the service charge'
        })
      )
    )
    // Reopen the order to drop the charge, as staff would before re-billing.
    await db
      .update(salesOrdersTable)
      .set({ status: 'ready' })
      .where(eq(salesOrdersTable.id, orderId))
    const order = await asUser(ws.staff, () =>
      getOrderByIdAction({ orderId, restaurantId: ws.restaurant.id })
    )
    expectData(order)
    expectData(
      await asUser(ws.staff, () =>
        updateOrderItemsAction({
          orderId,
          restaurantId: ws.restaurant.id,
          items: order.data.items.map(i => ({
            id: i.id,
            quantity: i.quantity
          })),
          chargeIds: []
        })
      )
    )

    const voided = await db.query.invoiceChargesTable.findMany({
      where: eq(invoiceChargesTable.invoiceId, invoice.id)
    })
    expect(voided).toHaveLength(1)
    expectMoney(voided[0]!.total, '2.00', 2)
    // The order's row is gone, so only the link to it was cleared.
    expect(voided[0]!.salesOrderChargeId).toBeNull()
  })

  test('a zero charge on a zero total bill is paid on issue', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '0.00' })
    const service = await addCharge(ws)
    const orderId = await completedOrder(ws, ops, [service.id])
    const invoice = await invoiceFor(ws, [orderId])
    expect(invoice.charges).toHaveLength(1)
    expectMoney(invoice.charges[0]!.amount, '0.00', 2)
    expect(invoice.settlementStatus).toBe('paid')
  })

  test('payments settle at the total including charges, not a cent more', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    const service = await addCharge(ws, { value: '12.5' })
    const orderId = await completedOrder(ws, ops, [service.id], 3)
    const invoice = await invoiceFor(ws, [orderId])
    // 29.97 of items and 12.5% of it, 3.74625, rounded to 3.75.
    expectMoney(invoice.total, '33.72', 2)

    const pay = (amount: string) =>
      asUser(ws.staff, () =>
        recordPaymentAction({
          restaurantId: ws.restaurant.id,
          invoiceId: invoice.id,
          method: 'cash',
          amount
        })
      )
    expectServerError(await pay('33.73'), 'exceeds the balance due')
    const settled = await pay('33.72')
    expectData(settled)
    expect(settled.data.settlementStatus).toBe('paid')
  })
})
