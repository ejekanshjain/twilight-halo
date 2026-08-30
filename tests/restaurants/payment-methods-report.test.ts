import { afterEach, describe, expect, test } from 'bun:test'
import { and, eq } from 'drizzle-orm'
import {
  createInvoiceFromOrdersAction,
  recordPaymentAction,
  voidPaymentAction
} from '~/app/(app)/actions/invoices'
import { getReportAction } from '~/app/(app)/actions/report'
import { db } from '~/db'
import { paymentsTable } from '~/db/schema'
import { asUser, expectData, Fixtures } from '../helpers'

const paymentReport = (restaurantId: string, from: Date, to: Date) =>
  getReportAction({ slug: 'payment-methods', restaurantId, from, to })

describe('payment methods report', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  const range = {
    from: new Date('2026-01-01T00:00:00.000Z'),
    to: new Date('2026-02-01T00:00:00.000Z')
  }

  async function seedPaidOrder(
    ws: Awaited<ReturnType<Fixtures['workspace']>>,
    amount: string,
    method: 'cash' | 'card' | 'upi',
    receivedAt: Date
  ) {
    const ops = await fx.ops(ws.restaurant, { menuPrice: amount })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: amount
      },
      total: amount,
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
    await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method,
        amount,
        receivedAt
      })
    )
  }

  test('aggregates payments by method, net of refunds', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    // 2x cash @100, 1x card @50.
    await seedPaidOrder(
      ws,
      '100.00',
      'cash',
      new Date('2026-01-05T00:00:00.000Z')
    )
    await seedPaidOrder(
      ws,
      '100.00',
      'cash',
      new Date('2026-01-06T00:00:00.000Z')
    )
    await seedPaidOrder(
      ws,
      '50.00',
      'card',
      new Date('2026-01-07T00:00:00.000Z')
    )

    const report = await asUser(ws.owner, () =>
      paymentReport(ws.restaurant.id, range.from, range.to)
    )
    expectData(report)
    const k = (label: string) =>
      report.data.kpis.find(k => k.label === label)?.value
    expect(k('Payments received')).toBe('₹250.00')
    expect(k('Payment count')).toBe('3')

    const table = report.data.tables.find(t => t.title === 'Payment methods')
    expect(table?.rows.map(r => r[0])).toEqual(['Cash', 'Card'])
    expect(table?.rows[0]?.[1]).toBe('₹200.00')
    expect(table?.rows[0]?.[2]).toBe('2')
    expect(table?.rows[1]?.[1]).toBe('₹50.00')
  })

  test('voided payments are excluded', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await seedPaidOrder(
      ws,
      '100.00',
      'cash',
      new Date('2026-01-05T00:00:00.000Z')
    )
    await seedPaidOrder(
      ws,
      '60.00',
      'upi',
      new Date('2026-01-06T00:00:00.000Z')
    )

    // Void the UPI payment.
    const [payment] = await db
      .select({ id: paymentsTable.id, method: paymentsTable.method })
      .from(paymentsTable)
      .where(
        and(
          eq(paymentsTable.restaurantId, ws.restaurant.id),
          eq(paymentsTable.method, 'upi')
        )
      )
    if (!payment) throw new Error('Expected UPI payment')
    await asUser(ws.owner, () =>
      voidPaymentAction({
        restaurantId: ws.restaurant.id,
        paymentId: payment.id,
        voidReason: 'test void'
      })
    )

    const report = await asUser(ws.owner, () =>
      paymentReport(ws.restaurant.id, range.from, range.to)
    )
    expectData(report)
    const table = report.data.tables.find(t => t.title === 'Payment methods')
    expect(table?.rows.map(r => r[0])).toEqual(['Cash'])
    expect(table?.rows[0]?.[1]).toBe('₹100.00')
    const k = (label: string) =>
      report.data.kpis.find(k => k.label === label)?.value
    expect(k('Payments received')).toBe('₹100.00')
  })
})
