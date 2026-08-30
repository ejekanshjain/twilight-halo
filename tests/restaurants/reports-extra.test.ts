import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import {
  createInvoiceFromOrdersAction,
  recordPaymentAction,
  refundPaymentAction
} from '~/app/(app)/actions/invoices'
import { getReportAction } from '~/app/(app)/actions/report'
import { db } from '~/db'
import {
  orderReviewsTable,
  paymentRefundsTable,
  paymentsTable,
  restaurantTableSessionsTable,
  salesOrdersTable
} from '~/db/schema'
import { reportSlugs } from '~/lib/reports/registry'
import { asUser, expectData, Fixtures } from '../helpers'

const report = (
  slug: (typeof reportSlugs)[number],
  restaurantId: string,
  from: Date,
  to: Date
) => getReportAction({ slug, restaurantId, from, to })

const range = {
  from: new Date('2026-01-01T00:00:00.000Z'),
  to: new Date('2026-02-01T00:00:00.000Z')
}

describe('product mix report', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('aggregates per-item quantity and revenue', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, {
      menuPrice: '100.00',
      itemName: 'Biryani'
    })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00',
        categoryName: 'Mains'
      },
      total: '100.00',
      status: 'completed'
    })
    await db
      .update(salesOrdersTable)
      .set({ createdAt: new Date('2026-01-10T00:00:00.000Z') })
      .where(eq(salesOrdersTable.id, order.id))

    const result = await asUser(ws.owner, () =>
      report('product-mix', ws.restaurant.id, range.from, range.to)
    )
    expectData(result)
    const k = (label: string) =>
      result.data.kpis.find(k => k.label === label)?.value
    expect(k('Items sold')).toBe('1')
    expect(k('Item revenue')).toBe('₹100.00')

    const table = result.data.tables.find(t => t.title === 'Product mix')
    expect(table?.rows[0]?.[0]).toBe('Biryani')
    expect(table?.rows[0]?.[3]).toBe('₹100.00')
  })
})

describe('table utilization report', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('counts sessions and revenue per table', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '50.00'
      },
      total: '50.00',
      status: 'completed'
    })
    await db
      .update(salesOrdersTable)
      .set({ createdAt: new Date('2026-01-10T00:00:00.000Z') })
      .where(eq(salesOrdersTable.id, order.id))
    // The fx.ops session starts "now"; back-date it into the range so the
    // utilization report counts it.
    await db
      .update(restaurantTableSessionsTable)
      .set({ startedAt: new Date('2026-01-10T00:00:00.000Z') })
      .where(eq(restaurantTableSessionsTable.id, ops.session.id))

    const result = await asUser(ws.owner, () =>
      report('table-utilization', ws.restaurant.id, range.from, range.to)
    )
    expectData(result)
    const table = result.data.tables.find(t => t.title === 'Table utilization')
    expect(table?.rows.length).toBeGreaterThan(0)
    expect(table?.rows[0]?.[1]).toBe('1') // sessions
    expect(table?.rows[0]?.[2]).toBe('₹50.00')
  })
})

describe('refunds & voids report', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('counts refunds, voids, and cancellations', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      total: '100.00',
      status: 'completed'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Guest' }
      })
    )
    expectData(inv)
    const pay = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'cash',
        amount: '100.00',
        receivedAt: new Date('2026-01-10T00:00:00.000Z')
      })
    )
    expectData(pay)

    // Refund the payment.
    const [paymentRow] = await db
      .select({ id: paymentsTable.id })
      .from(paymentsTable)
      .where(eq(paymentsTable.restaurantId, ws.restaurant.id))
    if (!paymentRow) throw new Error('Expected payment')
    await asUser(ws.owner, () =>
      refundPaymentAction({
        restaurantId: ws.restaurant.id,
        paymentId: paymentRow.id,
        method: 'cash',
        amount: '100.00',
        reason: 'test refund'
      })
    )
    // The refund's refundedAt defaults to "now"; back-date it into the range.
    await db
      .update(paymentRefundsTable)
      .set({ refundedAt: new Date('2026-01-10T00:00:00.000Z') })
      .where(eq(paymentRefundsTable.paymentId, paymentRow.id))

    const result = await asUser(ws.owner, () =>
      report('refunds-voids', ws.restaurant.id, range.from, range.to)
    )
    expectData(result)
    const k = (label: string) =>
      result.data.kpis.find(k => k.label === label)?.value
    expect(k('Refunds')).toBe('₹100.00')
  })
})

describe('customer insights report', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('reports top customers and average rating', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      total: '100.00',
      status: 'completed',
      customerPhone: '9000000001'
    })
    await db
      .update(salesOrdersTable)
      .set({ createdAt: new Date('2026-01-10T00:00:00.000Z') })
      .where(eq(salesOrdersTable.id, order.id))
    // A review for the rating KPI, back-dated into the range (createdAt
    // defaults to now otherwise).
    await db.insert(orderReviewsTable).values({
      salesOrderId: order.id,
      restaurantId: ws.restaurant.id,
      rating: 5,
      comment: 'Great',
      createdAt: new Date('2026-01-10T00:00:00.000Z')
    })

    const result = await asUser(ws.owner, () =>
      report('customer-insights', ws.restaurant.id, range.from, range.to)
    )
    expectData(result)
    const k = (label: string) =>
      result.data.kpis.find(k => k.label === label)?.value
    expect(k('Avg rating')).toBe('5.0 / 5')
    const table = result.data.tables.find(t => t.title === 'Top customers')
    expect(table?.rows[0]?.[0]).toBe('9000000001')
    expect(table?.rows[0]?.[2]).toBe('₹100.00')
  })
})
