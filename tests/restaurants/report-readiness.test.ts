import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { eq, sql } from 'drizzle-orm'
import { getRestaurantDashboard } from '~/app/(app)/actions/dashboard'
import {
  createInvoiceFromOrdersAction,
  recordPaymentAction,
  refundPaymentAction,
  voidInvoiceAction
} from '~/app/(app)/actions/invoices'
import { createSessionOrderAction } from '~/app/(app)/actions/live-sessions'
import { upsertMenuItemAction } from '~/app/(app)/actions/menu'
import { upsertTaxClassAction } from '~/app/(app)/actions/tax-classes'
import { db } from '~/db'
import { invoicesTable, menuItemsTable, salesOrdersTable } from '~/db/schema'
import { startOfLocalDate } from '~/lib/timezone'
import { asUser, expectData, expectMoney, Fixtures } from '../helpers'

type Workspace = Awaited<ReturnType<Fixtures['workspace']>>

const toRows = <T>(result: unknown): T[] =>
  Array.isArray(result)
    ? (result as T[])
    : ((result as { rows: T[] }).rows ?? [])

async function completedOrder(
  ws: Workspace,
  sessionId: string,
  items: { menuItemId: string; quantity: number }[]
) {
  const order = await asUser(ws.staff, () =>
    createSessionOrderAction({
      restaurantId: ws.restaurant.id,
      sessionId,
      items
    })
  )
  expectData(order)
  await db
    .update(salesOrdersTable)
    .set({ status: 'completed' })
    .where(eq(salesOrdersTable.id, order.data.id))
  return order.data
}

async function invoiceFor(ws: Workspace, orderIds: string[]) {
  const inv = await asUser(ws.staff, () =>
    createInvoiceFromOrdersAction({
      restaurantId: ws.restaurant.id,
      salesOrderIds: orderIds,
      customer: { customerName: 'Guest' }
    })
  )
  expectData(inv)
  return inv.data
}

/** The aggregation a future tax report would run: plain SQL over stored rows. */
async function taxRows(restaurantId: string, from: Date, to: Date) {
  return toRows<{
    name: string
    rate: string
    taxable: string
    amount: string
  }>(
    await db.execute(sql`
      SELECT s.name, s.rate::text AS rate, sum(s.taxable)::text AS taxable, sum(s.amount)::text AS amount
      FROM invoice_tax_summary s
      JOIN invoices v ON v.id = s.invoice_id
      WHERE v.restaurant_id = ${restaurantId}
        AND v.status = 'issued'
        AND v.issued_at >= ${from.toISOString()}::timestamptz
        AND v.issued_at < ${to.toISOString()}::timestamptz
      GROUP BY s.name, s.rate
      ORDER BY s.name
    `)
  )
}

describe('report readiness', () => {
  const fx = new Fixtures()
  afterEach(() => {
    setSystemTime()
    return fx.cleanup()
  })

  test('stored rows aggregate to exact per-rate, non-taxable, payment, and refund figures', async () => {
    setSystemTime(new Date('2026-03-01T10:00:00.000Z'))
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { taxRounding: 'line', roundingMode: 'half_up' }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const taxClass = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'GST 5%',
        isDefault: false,
        includedInPrice: false,
        rates: [
          { name: 'CGST', rate: 2.5 },
          { name: 'SGST', rate: 2.5 }
        ]
      })
    )
    expectData(taxClass)
    await db
      .update(menuItemsTable)
      .set({ isTaxable: true, taxClassId: taxClass.data.id })
      .where(eq(menuItemsTable.id, ops.menuItem.id))
    const water = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        restaurantId: ws.restaurant.id,
        name: 'Water',
        type: 'veg',
        status: 'active',
        categoryId: ops.category.id,
        price: '50.00',
        isAvailable: true,
        isFeatured: false,
        sortOrder: 1,
        isTaxable: false,
        imageUrls: []
      })
    )
    expectData(water)

    const taxed = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    const untaxed = await completedOrder(ws, ops.session.id, [
      { menuItemId: water.data.id, quantity: 1 }
    ])
    const voided = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    const taxedInvoice = await invoiceFor(ws, [taxed.id])
    const untaxedInvoice = await invoiceFor(ws, [untaxed.id])
    const voidedInvoice = await invoiceFor(ws, [voided.id])
    // The database clock is real time, so pin the issue instant explicitly.
    await db
      .update(invoicesTable)
      .set({ issuedAt: new Date('2026-03-01T10:00:00.000Z') })
      .where(eq(invoicesTable.restaurantId, ws.restaurant.id))
    expectData(
      await asUser(ws.owner, () =>
        voidInvoiceAction({
          restaurantId: ws.restaurant.id,
          invoiceId: voidedInvoice.id,
          voidReason: 'test'
        })
      )
    )

    const paid = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: taxedInvoice.id,
        method: 'cash',
        amount: '105.00'
      })
    )
    expectData(paid)
    expectData(
      await asUser(ws.owner, () =>
        refundPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId: paid.data.payment.id,
          method: 'cash',
          amount: '5.00',
          reason: 'goodwill'
        })
      )
    )

    const from = new Date('2026-02-28T00:00:00.000Z')
    const to = new Date('2026-03-03T00:00:00.000Z')
    const rows = await taxRows(ws.restaurant.id, from, to)
    expect(rows.map(r => [r.name, r.rate.slice(0, 3)])).toEqual([
      ['CGST', '2.5'],
      ['SGST', '2.5']
    ])
    for (const row of rows) {
      expectMoney(row.taxable, '100.00', 2)
      expectMoney(row.amount, '2.50', 2)
    }

    const [nonTaxable] = toRows<{ total: string }>(
      await db.execute(sql`
        SELECT coalesce(sum(i.total), 0)::text AS total
        FROM invoice_items i JOIN invoices v ON v.id = i.invoice_id
        WHERE v.restaurant_id = ${ws.restaurant.id} AND v.status = 'issued' AND i.is_taxable = false
      `)
    )
    expectMoney(nonTaxable!.total, '50.00', 2)
    expect(untaxedInvoice.total.startsWith('50.00')).toBe(true)

    const [money] = toRows<{ paid: string; refunded: string }>(
      await db.execute(sql`
        SELECT coalesce(sum(p.amount), 0)::text AS paid, coalesce(sum(p.refunded_amount), 0)::text AS refunded
        FROM payments p WHERE p.restaurant_id = ${ws.restaurant.id} AND p.status <> 'voided'
      `)
    )
    expectMoney(money!.paid, '105.00', 2)
    expectMoney(money!.refunded, '5.00', 2)

    const invoice = await db.query.invoicesTable.findFirst({
      where: eq(invoicesTable.id, taxedInvoice.id)
    })
    expect(invoice?.taxRounding).toBe('line')
    expect(invoice?.roundingMode).toBe('half_up')
    expectMoney(invoice?.totalTax, '5.00', 2)
    expectMoney(invoice?.amountRefunded, '5.00', 2)
  })

  test('the invoice tax table equals the header under the invoice policy where item rows would not', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: {
        country: 'US',
        currencyCode: 'USD',
        postalCode: '10001',
        gstin: null,
        pan: null,
        taxRounding: 'invoice',
        roundingMode: 'half_up'
      }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    const taxClass = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'Sales',
        isDefault: false,
        includedInPrice: false,
        rates: [{ name: 'Sales', rate: 8.25 }]
      })
    )
    expectData(taxClass)
    await db
      .update(menuItemsTable)
      .set({ isTaxable: true, taxClassId: taxClass.data.id })
      .where(eq(menuItemsTable.id, ops.menuItem.id))
    const orders = []
    for (let i = 0; i < 3; i++) {
      orders.push(
        await completedOrder(ws, ops.session.id, [
          { menuItemId: ops.menuItem.id, quantity: 1 }
        ])
      )
    }
    const inv = await invoiceFor(
      ws,
      orders.map(o => o.id)
    )

    const [summary] = toRows<{ amount: string }>(
      await db.execute(
        sql`SELECT sum(amount)::text AS amount FROM invoice_tax_summary WHERE invoice_id = ${inv.id}`
      )
    )
    const [items] = toRows<{ amount: string }>(
      await db.execute(sql`
        SELECT sum(t.amount)::text AS amount FROM invoice_item_tax_rates t
        JOIN invoice_items i ON i.id = t.invoice_item_id WHERE i.invoice_id = ${inv.id}
      `)
    )
    expectMoney(summary!.amount, '2.47', 2)
    expectMoney(items!.amount, '2.46', 2)
    expectMoney(inv.total, '32.44', 2)
  })

  test('inclusive VAT under the invoice policy: the tax table taxable equals the invoice subtotal', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: {
        country: 'GB',
        currencyCode: 'GBP',
        postalCode: 'SW1A 1AA',
        gstin: null,
        pan: null,
        taxRounding: 'invoice',
        roundingMode: 'half_up'
      }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '10.00' })
    const taxClass = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'VAT',
        isDefault: false,
        includedInPrice: true,
        rates: [{ name: 'VAT', rate: 20 }]
      })
    )
    expectData(taxClass)
    await db
      .update(menuItemsTable)
      .set({ isTaxable: true, taxClassId: taxClass.data.id })
      .where(eq(menuItemsTable.id, ops.menuItem.id))
    const a = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    const b = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    const inv = await invoiceFor(ws, [a.id, b.id])

    const invoice = await db.query.invoicesTable.findFirst({
      where: eq(invoicesTable.id, inv.id)
    })
    const [row] = toRows<{ taxable: string; amount: string }>(
      await db.execute(
        sql`SELECT taxable::text AS taxable, amount::text AS amount FROM invoice_tax_summary WHERE invoice_id = ${inv.id}`
      )
    )
    expectMoney(invoice!.total, '20.00', 2)
    expectMoney(invoice!.totalTax, '3.33', 2)
    expectMoney(invoice!.subTotal, '16.67', 2)
    expectMoney(row!.amount, '3.33', 2)
    expectMoney(row!.taxable, '16.67', 2)
  })

  test('range boundaries follow the restaurant zone', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const taxClass = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'GST',
        isDefault: false,
        includedInPrice: false,
        rates: [{ name: 'GST', rate: 5 }]
      })
    )
    expectData(taxClass)
    await db
      .update(menuItemsTable)
      .set({ isTaxable: true, taxClassId: taxClass.data.id })
      .where(eq(menuItemsTable.id, ops.menuItem.id))

    const inside = await invoiceFor(ws, [
      (
        await completedOrder(ws, ops.session.id, [
          { menuItemId: ops.menuItem.id, quantity: 1 }
        ])
      ).id
    ])
    const outside = await invoiceFor(ws, [
      (
        await completedOrder(ws, ops.session.id, [
          { menuItemId: ops.menuItem.id, quantity: 1 }
        ])
      ).id
    ])
    // 23:30 and 00:30 India time around the end of 2026-03-01.
    await db
      .update(invoicesTable)
      .set({ issuedAt: new Date('2026-03-01T18:00:00.000Z') })
      .where(eq(invoicesTable.id, inside.id))
    await db
      .update(invoicesTable)
      .set({ issuedAt: new Date('2026-03-01T19:00:00.000Z') })
      .where(eq(invoicesTable.id, outside.id))

    const zone = ws.restaurant.timezone
    const rows = await taxRows(
      ws.restaurant.id,
      startOfLocalDate('2026-03-01', zone),
      startOfLocalDate('2026-03-02', zone)
    )
    expect(rows).toHaveLength(1)
    expectMoney(rows[0]!.amount, '5.00', 2)
  })

  test('revenue, payments received, and average order value reconcile at the currency scale', async () => {
    setSystemTime(new Date('2026-03-01T10:00:00.000Z'))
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
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    const taxClass = await asUser(ws.owner, () =>
      upsertTaxClassAction({
        restaurantId: ws.restaurant.id,
        name: 'Sales',
        isDefault: false,
        includedInPrice: false,
        rates: [{ name: 'Sales', rate: 8.25 }]
      })
    )
    expectData(taxClass)
    await db
      .update(menuItemsTable)
      .set({ isTaxable: true, taxClassId: taxClass.data.id })
      .where(eq(menuItemsTable.id, ops.menuItem.id))

    for (let i = 0; i < 3; i++) {
      const order = await completedOrder(ws, ops.session.id, [
        { menuItemId: ops.menuItem.id, quantity: 1 }
      ])
      const invoice = await invoiceFor(ws, [order.id])
      expectMoney(invoice.total, '10.81', 2)
      expectData(
        await asUser(ws.staff, () =>
          recordPaymentAction({
            restaurantId: ws.restaurant.id,
            invoiceId: invoice.id,
            method: 'cash',
            amount: '10.81',
            receivedAt: new Date('2026-03-01T10:00:00.000Z')
          })
        )
      )
    }
    // The database clock is real time, so pin the order instants explicitly.
    await db
      .update(salesOrdersTable)
      .set({ createdAt: new Date('2026-03-01T10:00:00.000Z') })
      .where(eq(salesOrdersTable.restaurantId, ws.restaurant.id))

    const dashboard = await asUser(ws.owner, () =>
      getRestaurantDashboard({
        restaurantId: ws.restaurant.id,
        from: new Date('2026-02-28T00:00:00.000Z'),
        to: new Date('2026-03-02T00:00:00.000Z')
      })
    )
    expectData(dashboard)
    expect(dashboard.data.financial?.revenue).toBe(32.43)
    expect(dashboard.data.financial?.paymentsReceived).toBe(32.43)
    // 32.43 / 3 in floats is 10.810000000000002.
    expect(dashboard.data.financial?.averageOrderValue).toBe(10.81)
  })

  test('the dashboard average order value is rounded to the currency digits', async () => {
    setSystemTime(new Date('2026-03-01T10:00:00.000Z'))
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: {
        country: 'KW',
        currencyCode: 'KWD',
        postalCode: '13001',
        gstin: null,
        pan: null
      }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '1.250' })
    const second = await asUser(ws.owner, () =>
      upsertMenuItemAction({
        restaurantId: ws.restaurant.id,
        name: 'Tea',
        type: 'veg',
        status: 'active',
        categoryId: ops.category.id,
        price: '1.255',
        isAvailable: true,
        isFeatured: false,
        sortOrder: 1,
        isTaxable: false,
        imageUrls: []
      })
    )
    expectData(second)
    await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    await completedOrder(ws, ops.session.id, [
      { menuItemId: second.data.id, quantity: 1 }
    ])
    // The database clock is real time, so pin the order instants explicitly.
    await db
      .update(salesOrdersTable)
      .set({ createdAt: new Date('2026-03-01T10:00:00.000Z') })
      .where(eq(salesOrdersTable.restaurantId, ws.restaurant.id))

    const dashboard = await asUser(ws.owner, () =>
      getRestaurantDashboard({
        restaurantId: ws.restaurant.id,
        from: new Date('2026-02-28T00:00:00.000Z'),
        to: new Date('2026-03-02T00:00:00.000Z')
      })
    )
    expectData(dashboard)
    expect(dashboard.data.financial?.revenue).toBe(2.505)
    // (1.250 + 1.255) / 2 = 1.2525, rounded half up at three digits.
    expect(dashboard.data.financial?.averageOrderValue).toBe(1.253)
  })
})
