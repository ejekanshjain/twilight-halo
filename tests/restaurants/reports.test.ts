import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import {
  createInvoiceFromOrdersAction,
  recordPaymentAction,
  refundPaymentAction,
  voidInvoiceAction,
  voidPaymentAction
} from '~/app/(app)/actions/invoices'
import { createSessionOrderAction } from '~/app/(app)/actions/live-sessions'
import { upsertMenuItemAction } from '~/app/(app)/actions/menu'
import {
  getItemsReport,
  getPaymentsReport,
  getSalesReport,
  getTablesReport,
  getTaxesReport
} from '~/app/(app)/actions/reports'
import { upsertTaxClassAction } from '~/app/(app)/actions/tax-classes'
import { db } from '~/db'
import {
  invoicesTable,
  menuItemsTable,
  paymentRefundsTable,
  paymentsTable,
  restaurantChargesTable,
  restaurantsTable,
  restaurantTableSessionsTable,
  salesOrdersTable
} from '~/db/schema'
import { startOfLocalDate } from '~/lib/timezone'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  expectValidationError,
  Fixtures
} from '../helpers'

type Workspace = Awaited<ReturnType<Fixtures['workspace']>>

/**
 * Asia/Kolkata (the fixture zone) is UTC+5:30, so 18:00Z on 1 March is 23:30
 * local on 1 March and 19:00Z is 00:30 local on 2 March. Both instants sit on
 * the same UTC day, which is what makes the bucket assertions meaningful.
 */
const LATE_MAR_1 = new Date('2026-03-01T18:00:00.000Z')
const EARLY_MAR_2 = new Date('2026-03-01T19:00:00.000Z')

type ReportInput = { restaurantId: string; from: Date; to: Date }

function localRange(
  ws: Workspace,
  fromKey: string,
  toKey: string
): ReportInput {
  const zone = ws.restaurant.timezone
  return {
    restaurantId: ws.restaurant.id,
    from: startOfLocalDate(fromKey, zone),
    to: startOfLocalDate(toKey, zone)
  }
}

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

async function invoiceFor(ws: Workspace, orderIds: string[], issuedAt: Date) {
  const invoice = await asUser(ws.staff, () =>
    createInvoiceFromOrdersAction({
      restaurantId: ws.restaurant.id,
      salesOrderIds: orderIds,
      customer: { customerName: 'Guest' }
    })
  )
  expectData(invoice)
  // The database clock is real time, so pin the issue instant explicitly.
  await db
    .update(invoicesTable)
    .set({ issuedAt })
    .where(eq(invoicesTable.id, invoice.data.id))
  return invoice.data
}

async function taxedMenu(
  ws: Workspace,
  rates: { name: string; rate: number }[],
  options: { includedInPrice?: boolean; menuPrice?: string } = {}
) {
  const ops = await fx.ops(ws.restaurant, {
    menuPrice: options.menuPrice ?? '100.00'
  })
  const taxClass = await asUser(ws.owner, () =>
    upsertTaxClassAction({
      restaurantId: ws.restaurant.id,
      name: 'GST',
      isDefault: false,
      includedInPrice: options.includedInPrice ?? false,
      rates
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

  return { ...ops, water: water.data }
}

const fx = new Fixtures()

afterEach(() => {
  setSystemTime()
  return fx.cleanup()
})

describe('report access', () => {
  test('owners and admins can load reports; staff, outsiders, and guests cannot', async () => {
    const ws = await fx.workspace()
    const outsider = await fx.platformUser('admin')
    const input = localRange(ws, '2026-03-01', '2026-03-02')

    expectData(await asUser(ws.owner, () => getSalesReport(input)))
    expectData(await asUser(ws.admin, () => getSalesReport(input)))
    expectServerError(await asUser(ws.staff, () => getSalesReport(input)))
    expectServerError(await asUser(outsider, () => getSalesReport(input)))
    expectServerError(await asAnonymous(() => getSalesReport(input)))
  })

  test('every report enforces manager access', async () => {
    const ws = await fx.workspace()
    const input = localRange(ws, '2026-03-01', '2026-03-02')

    const actions: Array<
      (input: ReportInput) => Promise<{
        data?: unknown
        serverError?: string
        validationErrors?: unknown
      }>
    > = [getItemsReport, getTaxesReport, getPaymentsReport, getTablesReport]

    for (const action of actions) {
      expectServerError(await asUser(ws.staff, () => action(input)))
      expectData(await asUser(ws.admin, () => action(input)))
    }
  })

  test('rejects an inverted range', async () => {
    const ws = await fx.workspace()
    expectValidationError(
      await asUser(ws.owner, () =>
        getSalesReport({
          restaurantId: ws.restaurant.id,
          from: new Date('2026-03-02T00:00:00.000Z'),
          to: new Date('2026-03-01T00:00:00.000Z')
        })
      )
    )
  })
})

describe('sales report', () => {
  test('sums completed orders only and buckets on the restaurant local day', async () => {
    const ws = await fx.workspace()
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const menuItem = { ...ops.menuItem, price: '100.00' }
    const placement = { tableId: ops.table.id, sessionId: ops.session.id }

    const lateOrder = await fx.seedOrder(ws.restaurant, {
      menuItem,
      ...placement,
      total: '100.00'
    })
    const earlyOrder = await fx.seedOrder(ws.restaurant, {
      menuItem,
      ...placement,
      total: '33.33'
    })
    const cancelled = await fx.seedOrder(ws.restaurant, {
      menuItem,
      ...placement,
      status: 'cancelled'
    })
    const pending = await fx.seedOrder(ws.restaurant, {
      menuItem,
      ...placement,
      status: 'pending'
    })
    for (const [order, createdAt] of [
      [lateOrder, LATE_MAR_1],
      [earlyOrder, EARLY_MAR_2],
      [cancelled, EARLY_MAR_2],
      [pending, EARLY_MAR_2]
    ] as const) {
      await db
        .update(salesOrdersTable)
        .set({ createdAt })
        .where(eq(salesOrdersTable.id, order.id))
    }

    const result = await asUser(ws.owner, () =>
      getSalesReport(localRange(ws, '2026-03-01', '2026-03-04'))
    )
    expectData(result)
    const { totals, rows, bySource, deltas } = result.data

    expect(totals.orders).toBe(2)
    expect(totals.cancelledOrders).toBe(1)
    expect(totals.net).toBe('133.33')
    // 133.33 / 2 = 66.665, rounded half up at the INR scale.
    expect(totals.averageOrderValue).toBe('66.67')
    expect(deltas.net).toBeNull()
    expect(deltas.orders).toBeNull()

    expect(rows.map(row => row.bucket)).toEqual([
      '2026-03-01',
      '2026-03-02',
      '2026-03-03'
    ])
    expect(rows.map(row => [row.orders, row.net])).toEqual([
      [1, '100.00'],
      [1, '33.33'],
      [0, '0.00']
    ])
    expect(bySource).toEqual([{ source: 'qr', orders: 2, net: '133.33' }])
  })

  test('compares against the previous period of equal length', async () => {
    const ws = await fx.workspace()
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const menuItem = { ...ops.menuItem, price: '100.00' }
    const placement = { tableId: ops.table.id, sessionId: ops.session.id }

    const previous = await fx.seedOrder(ws.restaurant, {
      menuItem,
      ...placement,
      total: '50.00'
    })
    const current = await fx.seedOrder(ws.restaurant, {
      menuItem,
      ...placement,
      total: '100.00'
    })
    await db
      .update(salesOrdersTable)
      .set({ createdAt: new Date('2026-02-28T10:00:00.000Z') })
      .where(eq(salesOrdersTable.id, previous.id))
    await db
      .update(salesOrdersTable)
      .set({ createdAt: new Date('2026-03-01T10:00:00.000Z') })
      .where(eq(salesOrdersTable.id, current.id))

    const result = await asUser(ws.owner, () =>
      getSalesReport(localRange(ws, '2026-03-01', '2026-03-02'))
    )
    expectData(result)
    expect(result.data.totals.net).toBe('100.00')
    expect(result.data.deltas.net).toBe(100)
    expect(result.data.deltas.orders).toBe(0)
  })
})

describe('items report', () => {
  test('groups item lines by the name and category captured on the order', async () => {
    const ws = await fx.workspace()
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const placement = { tableId: ops.table.id, sessionId: ops.session.id }
    const dosa = {
      id: ops.menuItem.id,
      name: 'Dosa',
      price: '100.00',
      categoryName: 'Mains'
    }
    const chai = {
      id: ops.menuItem.id,
      name: 'Chai',
      price: '20.00',
      categoryName: null
    }
    const dessertChai = { ...chai, categoryName: 'Desserts' }

    const orders = [
      await fx.seedOrder(ws.restaurant, { menuItem: dosa, ...placement }),
      await fx.seedOrder(ws.restaurant, { menuItem: dosa, ...placement }),
      await fx.seedOrder(ws.restaurant, { menuItem: chai, ...placement }),
      await fx.seedOrder(ws.restaurant, {
        menuItem: dessertChai,
        ...placement
      }),
      await fx.seedOrder(ws.restaurant, {
        menuItem: dosa,
        ...placement,
        status: 'cancelled'
      })
    ]
    for (const order of orders) {
      await db
        .update(salesOrdersTable)
        .set({ createdAt: LATE_MAR_1 })
        .where(eq(salesOrdersTable.id, order.id))
    }

    const result = await asUser(ws.owner, () =>
      getItemsReport(localRange(ws, '2026-03-01', '2026-03-02'))
    )
    expectData(result)
    const { totals, rows, byCategory } = result.data

    // Chai sold under two categories, so totals.items counts 3 (item, category) groups.
    expect(totals).toEqual({ quantity: 4, items: 3, net: '240.00' })
    expect(rows).toEqual([
      {
        name: 'Dosa',
        category: 'Mains',
        quantity: 2,
        orders: 2,
        gross: '200.00',
        discounts: '0.00',
        net: '200.00'
      },
      {
        name: 'Chai',
        category: 'Desserts',
        quantity: 1,
        orders: 1,
        gross: '20.00',
        discounts: '0.00',
        net: '20.00'
      },
      {
        name: 'Chai',
        category: 'Uncategorized',
        quantity: 1,
        orders: 1,
        gross: '20.00',
        discounts: '0.00',
        net: '20.00'
      }
    ])
    expect(byCategory).toEqual([
      { category: 'Mains', quantity: 2, net: '200.00' },
      { category: 'Desserts', quantity: 1, net: '20.00' },
      { category: 'Uncategorized', quantity: 1, net: '20.00' }
    ])
  })
})

describe('taxes report', () => {
  test('aggregates the invoice tax table per rate and excludes voided invoices', async () => {
    setSystemTime(new Date('2026-03-01T10:00:00.000Z'))
    const ws = await fx.workspace({ plan: 'pro' })
    const menu = await taxedMenu(ws, [
      { name: 'CGST', rate: 2.5 },
      { name: 'SGST', rate: 2.5 }
    ])

    const taxed = await completedOrder(ws, menu.session.id, [
      { menuItemId: menu.menuItem.id, quantity: 1 }
    ])
    const untaxed = await completedOrder(ws, menu.session.id, [
      { menuItemId: menu.water.id, quantity: 1 }
    ])
    const voided = await completedOrder(ws, menu.session.id, [
      { menuItemId: menu.menuItem.id, quantity: 1 }
    ])
    await invoiceFor(ws, [taxed.id], LATE_MAR_1)
    await invoiceFor(ws, [untaxed.id], EARLY_MAR_2)
    const voidedInvoice = await invoiceFor(ws, [voided.id], LATE_MAR_1)
    expectData(
      await asUser(ws.owner, () =>
        voidInvoiceAction({
          restaurantId: ws.restaurant.id,
          invoiceId: voidedInvoice.id,
          voidReason: 'Issued twice'
        })
      )
    )

    const result = await asUser(ws.owner, () =>
      getTaxesReport(localRange(ws, '2026-03-01', '2026-03-03'))
    )
    expectData(result)
    const { totals, rows, series } = result.data

    expect(totals).toEqual({
      invoices: 2,
      invoiced: '155.00',
      taxableSales: '100.00',
      nonTaxableSales: '50.00',
      tax: '5.00'
    })
    expect(rows).toEqual([
      { name: 'CGST', rate: 2.5, invoices: 1, taxable: '100.00', tax: '2.50' },
      { name: 'SGST', rate: 2.5, invoices: 1, taxable: '100.00', tax: '2.50' }
    ])
    // The taxed invoice was issued at 23:30 local on 1 March.
    expect(series).toEqual([
      { date: '2026-03-01', value: '5.00' },
      { date: '2026-03-02', value: '0.00' }
    ])
  })

  test('taxable sales reconcile to the invoice header under invoice rounding', async () => {
    setSystemTime(new Date('2026-03-01T10:00:00.000Z'))
    const ws = await fx.workspace({ plan: 'pro' })
    await db
      .update(restaurantsTable)
      .set({ taxRounding: 'invoice' })
      .where(eq(restaurantsTable.id, ws.restaurant.id))
    const menu = await taxedMenu(ws, [{ name: 'GST', rate: 5 }], {
      includedInPrice: true,
      menuPrice: '10.00'
    })

    // Three inclusive lines of 10.00 at 5%: each line's own tax rounds to
    // 0.48 (1.44 in total), but the header rounds once to 1.43. Summing line
    // nets would give 28.56 against an invoiced 30.00 and 1.43 tax.
    const orders = []
    for (let i = 0; i < 3; i++) {
      orders.push(
        await completedOrder(ws, menu.session.id, [
          { menuItemId: menu.menuItem.id, quantity: 1 }
        ])
      )
    }
    await invoiceFor(
      ws,
      orders.map(order => order.id),
      LATE_MAR_1
    )

    const result = await asUser(ws.owner, () =>
      getTaxesReport(localRange(ws, '2026-03-01', '2026-03-02'))
    )
    expectData(result)
    expect(result.data.totals).toEqual({
      invoices: 1,
      invoiced: '30.00',
      taxableSales: '28.57',
      nonTaxableSales: '0.00',
      tax: '1.43'
    })
    expect(result.data.rows).toEqual([
      { name: 'GST', rate: 5, invoices: 1, taxable: '28.57', tax: '1.43' }
    ])
  })
})

describe('charges in reports', () => {
  /** A completed staff order carrying the given registry charges. */
  async function orderWithCharges(
    ws: Workspace,
    sessionId: string,
    menuItemId: string,
    chargeIds: string[]
  ) {
    const order = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId,
        items: [{ menuItemId, quantity: 1 }],
        chargeIds
      })
    )
    expectData(order)
    await db
      .update(salesOrdersTable)
      .set({ status: 'completed', createdAt: LATE_MAR_1 })
      .where(eq(salesOrdersTable.id, order.data.id))
    return order.data
  }

  async function addCharges(ws: Workspace, taxClassId: string | null) {
    const [service, packaging] = await db
      .insert(restaurantChargesTable)
      .values([
        {
          restaurantId: ws.restaurant.id,
          name: 'Service charge',
          type: 'percentage',
          value: '10',
          taxClassId,
          sortOrder: 0
        },
        {
          restaurantId: ws.restaurant.id,
          name: 'Packaging fee',
          type: 'flat',
          value: '20.00',
          sortOrder: 1
        }
      ])
      .returning({ id: restaurantChargesTable.id })
    return [service!.id, packaging!.id]
  }

  test('sales keep gross to the items and show charges in their own column', async () => {
    const ws = await fx.workspace()
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const chargeIds = await addCharges(ws, null)
    await orderWithCharges(ws, ops.session.id, ops.menuItem.id, chargeIds)

    const result = await asUser(ws.owner, () =>
      getSalesReport(localRange(ws, '2026-03-01', '2026-03-02'))
    )
    expectData(result)
    const { totals, rows } = result.data
    expect([totals.gross, totals.charges, totals.tax, totals.net]).toEqual([
      '100.00',
      '30.00',
      '0.00',
      '130.00'
    ])
    expect(rows).toEqual([
      {
        bucket: '2026-03-01',
        orders: 1,
        gross: '100.00',
        discounts: '0.00',
        charges: '30.00',
        tax: '0.00',
        net: '130.00'
      }
    ])
  })

  test('taxable and non-taxable sales split charges by whether they are taxed', async () => {
    setSystemTime(new Date('2026-03-01T10:00:00.000Z'))
    const ws = await fx.workspace({ plan: 'pro' })
    const menu = await taxedMenu(ws, [{ name: 'GST', rate: 5 }])
    const item = await db.query.menuItemsTable.findFirst({
      where: eq(menuItemsTable.id, menu.menuItem.id),
      columns: { taxClassId: true }
    })
    const chargeIds = await addCharges(ws, item!.taxClassId)
    const order = await orderWithCharges(
      ws,
      menu.session.id,
      menu.menuItem.id,
      chargeIds
    )
    await invoiceFor(ws, [order.id], LATE_MAR_1)

    const result = await asUser(ws.owner, () =>
      getTaxesReport(localRange(ws, '2026-03-01', '2026-03-02'))
    )
    expectData(result)
    // Item 100.00 + 5.00 tax, service charge 10.00 + 0.50 tax, and an untaxed
    // packaging fee of 20.00.
    expect(result.data.totals).toEqual({
      invoices: 1,
      invoiced: '135.50',
      taxableSales: '110.00',
      nonTaxableSales: '20.00',
      tax: '5.50'
    })
    expect(result.data.rows).toEqual([
      { name: 'GST', rate: 5, invoices: 1, taxable: '110.00', tax: '5.50' }
    ])
  })
})

describe('payments report', () => {
  test('splits money received and refunded by method and ignores voided payments', async () => {
    setSystemTime(new Date('2026-03-01T10:00:00.000Z'))
    const ws = await fx.workspace({ plan: 'pro' })
    const menu = await taxedMenu(ws, [{ name: 'GST', rate: 5 }])

    const paidOrder = await completedOrder(ws, menu.session.id, [
      { menuItemId: menu.menuItem.id, quantity: 1 }
    ])
    const unpaidOrder = await completedOrder(ws, menu.session.id, [
      { menuItemId: menu.water.id, quantity: 1 }
    ])
    const paidInvoice = await invoiceFor(ws, [paidOrder.id], LATE_MAR_1)
    await invoiceFor(ws, [unpaidOrder.id], LATE_MAR_1)

    const cash = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: paidInvoice.id,
        method: 'cash',
        amount: '60.00'
      })
    )
    expectData(cash)
    const mistake = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: paidInvoice.id,
        method: 'upi',
        amount: '10.00'
      })
    )
    expectData(mistake)
    expectData(
      await asUser(ws.owner, () =>
        voidPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId: mistake.data.payment.id,
          voidReason: 'Entered by mistake'
        })
      )
    )
    const card = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: paidInvoice.id,
        method: 'card',
        amount: '45.00'
      })
    )
    expectData(card)
    const refund = await asUser(ws.owner, () =>
      refundPaymentAction({
        restaurantId: ws.restaurant.id,
        paymentId: cash.data.payment.id,
        method: 'upi',
        amount: '5.00',
        reason: 'Goodwill'
      })
    )
    expectData(refund)

    await db
      .update(paymentsTable)
      .set({ receivedAt: LATE_MAR_1 })
      .where(eq(paymentsTable.restaurantId, ws.restaurant.id))
    await db
      .update(paymentRefundsTable)
      .set({ refundedAt: EARLY_MAR_2 })
      .where(eq(paymentRefundsTable.paymentId, cash.data.payment.id))

    const result = await asUser(ws.owner, () =>
      getPaymentsReport(localRange(ws, '2026-03-01', '2026-03-03'))
    )
    expectData(result)
    const { totals, rows, series } = result.data

    // Outstanding: the unpaid 50.00 invoice plus the 5.00 the refund reopened
    // on the paid one, because an invoice's paid amount is net of refunds.
    expect(totals).toEqual({
      payments: 2,
      collected: '105.00',
      refunds: 1,
      refunded: '5.00',
      net: '100.00',
      outstanding: '55.00'
    })
    expect(rows).toEqual([
      {
        method: 'cash',
        payments: 1,
        collected: '60.00',
        refunds: 0,
        refunded: '0.00',
        net: '60.00'
      },
      {
        method: 'card',
        payments: 1,
        collected: '45.00',
        refunds: 0,
        refunded: '0.00',
        net: '45.00'
      },
      {
        method: 'upi',
        payments: 0,
        collected: '0.00',
        refunds: 1,
        refunded: '5.00',
        net: '-5.00'
      }
    ])
    expect(series).toEqual([
      { date: '2026-03-01', value: '105.00' },
      { date: '2026-03-02', value: '0.00' }
    ])
  })

  test('a refund outside the range does not count against payments inside it', async () => {
    setSystemTime(new Date('2026-03-01T10:00:00.000Z'))
    const ws = await fx.workspace({ plan: 'pro' })
    const menu = await taxedMenu(ws, [{ name: 'GST', rate: 5 }])
    const order = await completedOrder(ws, menu.session.id, [
      { menuItemId: menu.menuItem.id, quantity: 1 }
    ])
    const invoice = await invoiceFor(ws, [order.id], LATE_MAR_1)
    const payment = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: invoice.id,
        method: 'cash',
        amount: '105.00'
      })
    )
    expectData(payment)
    expectData(
      await asUser(ws.owner, () =>
        refundPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId: payment.data.payment.id,
          method: 'cash',
          amount: '105.00',
          reason: 'Order returned'
        })
      )
    )
    await db
      .update(paymentsTable)
      .set({ receivedAt: LATE_MAR_1 })
      .where(eq(paymentsTable.id, payment.data.payment.id))
    await db
      .update(paymentRefundsTable)
      .set({ refundedAt: new Date('2026-03-05T10:00:00.000Z') })
      .where(eq(paymentRefundsTable.paymentId, payment.data.payment.id))

    const result = await asUser(ws.owner, () =>
      getPaymentsReport(localRange(ws, '2026-03-01', '2026-03-02'))
    )
    expectData(result)
    expect(result.data.totals.collected).toBe('105.00')
    expect(result.data.totals.refunded).toBe('0.00')
    expect(result.data.totals.net).toBe('105.00')
  })
})

describe('tables report', () => {
  test('counts sessions by start time and completed orders per table', async () => {
    const ws = await fx.workspace()
    const busy = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const quiet = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const menuItem = { ...busy.menuItem, price: '100.00' }

    const orders = [
      await fx.seedOrder(ws.restaurant, {
        menuItem,
        tableId: busy.table.id,
        sessionId: busy.session.id,
        total: '100.00'
      }),
      await fx.seedOrder(ws.restaurant, {
        menuItem,
        tableId: busy.table.id,
        sessionId: busy.session.id,
        total: '50.00'
      }),
      await fx.seedOrder(ws.restaurant, {
        menuItem,
        tableId: quiet.table.id,
        sessionId: quiet.session.id,
        status: 'cancelled'
      })
    ]
    for (const order of orders) {
      await db
        .update(salesOrdersTable)
        .set({ createdAt: LATE_MAR_1 })
        .where(eq(salesOrdersTable.id, order.id))
    }
    await db
      .update(restaurantTableSessionsTable)
      .set({ startedAt: LATE_MAR_1 })
      .where(eq(restaurantTableSessionsTable.id, busy.session.id))
    // Started before the range: the session does not count, its table stays.
    await db
      .update(restaurantTableSessionsTable)
      .set({ startedAt: new Date('2026-02-20T10:00:00.000Z') })
      .where(eq(restaurantTableSessionsTable.id, quiet.session.id))

    const result = await asUser(ws.owner, () =>
      getTablesReport(localRange(ws, '2026-03-01', '2026-03-02'))
    )
    expectData(result)
    const { totals, rows } = result.data

    expect(totals).toEqual({ sessions: 1, orders: 2, net: '150.00' })
    expect(
      rows.map(row => [row.name, row.sessions, row.orders, row.net])
    ).toEqual([
      [busy.table.name, 1, 2, '150.00'],
      [quiet.table.name, 0, 0, '0.00']
    ])
    expect(rows[0]?.averageOrderValue).toBe('75.00')
  })
})
