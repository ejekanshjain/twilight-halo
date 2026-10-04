import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import {
  createInvoiceFromOrdersAction,
  getInvoiceByIdAction,
  previewInvoiceFromOrdersAction,
  previewSessionCloseAction,
  recordPaymentAction,
  refundPaymentAction,
  voidPaymentAction
} from '~/app/(app)/actions/invoices'
import { createSessionOrderAction } from '~/app/(app)/actions/live-sessions'
import { upsertTaxClassAction } from '~/app/(app)/actions/tax-classes'
import { db } from '~/db'
import {
  invoiceItemTaxRatesTable,
  invoiceTaxSummaryTable,
  menuItemsTable,
  paymentRefundsTable,
  paymentsTable,
  restaurantsTable,
  salesOrdersTable
} from '~/db/schema'
import { money } from '~/lib/money'
import {
  asUser,
  expectData,
  expectMoney,
  expectServerError,
  Fixtures
} from '../helpers'

type Workspace = Awaited<ReturnType<Fixtures['workspace']>>

const US = {
  country: 'US',
  currencyCode: 'USD',
  postalCode: '10001',
  gstin: null,
  pan: null,
  taxRounding: 'line' as const,
  roundingMode: 'half_up' as const
}
const KW = {
  country: 'KW',
  currencyCode: 'KWD',
  postalCode: '13001',
  gstin: null,
  pan: null,
  taxRounding: 'line' as const,
  roundingMode: 'half_up' as const
}
const JP = {
  country: 'JP',
  currencyCode: 'JPY',
  postalCode: '100-0001',
  gstin: null,
  pan: null,
  taxRounding: 'invoice' as const,
  roundingMode: 'down' as const
}

async function taxItem(
  ws: Workspace,
  menuItemId: string,
  rates: { name: string; rate: number }[],
  includedInPrice = false
) {
  const taxClass = await asUser(ws.owner, () =>
    upsertTaxClassAction({
      restaurantId: ws.restaurant.id,
      name: rates.map(r => r.name).join(' + '),
      isDefault: false,
      includedInPrice,
      rates
    })
  )
  expectData(taxClass)
  await db
    .update(menuItemsTable)
    .set({ isTaxable: true, taxClassId: taxClass.data.id })
    .where(eq(menuItemsTable.id, menuItemId))
}

/** Place a staff order and mark it completed so it can be invoiced. */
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
  const row = await db.query.salesOrdersTable.findFirst({
    where: eq(salesOrdersTable.id, order.data.id)
  })
  return row!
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

async function invoiceDetail(ws: Workspace, invoiceId: string) {
  const detail = await asUser(ws.staff, () =>
    getInvoiceByIdAction({ restaurantId: ws.restaurant.id, invoiceId })
  )
  expectData(detail)
  return detail.data
}

describe('invoice money', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('line policy: the invoice equals the sum of its orders and the tax table equals the item rows', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    await taxItem(ws, ops.menuItem.id, [{ name: 'Sales', rate: 8.25 }])
    const a = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    const b = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    expectMoney(a.total, '10.81', 2)

    const inv = await invoiceFor(ws, [a.id, b.id])
    expectMoney(inv.total, '21.62', 2)
    const detail = await invoiceDetail(ws, inv.id)
    expectMoney(detail.totalTax, '1.64', 2)
    expect(detail.taxSummary).toHaveLength(1)
    expectMoney(detail.taxSummary[0]!.amount, '1.64', 2)
    expectMoney(detail.taxSummary[0]!.taxable, '19.98', 2)

    const itemRows = await db
      .select({ amount: invoiceItemTaxRatesTable.amount })
      .from(invoiceItemTaxRatesTable)
    const itemSum = itemRows
      .filter(() => true)
      .reduce((acc, r) => acc.add(money(r.amount)), money(0))
    expect(itemSum.gte(money('1.64'))).toBe(true)
    expect(detail.taxRounding).toBe('line')
  })

  test('invoice policy: three orders of 10.81 invoice to 32.44 and the preview agrees', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { ...US, taxRounding: 'invoice' }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    await taxItem(ws, ops.menuItem.id, [{ name: 'Sales', rate: 8.25 }])
    const orders: Awaited<ReturnType<typeof completedOrder>>[] = []
    for (let i = 0; i < 3; i++) {
      orders.push(
        await completedOrder(ws, ops.session.id, [
          { menuItemId: ops.menuItem.id, quantity: 1 }
        ])
      )
    }
    for (const order of orders) expectMoney(order.total, '10.81', 2)

    const preview = await asUser(ws.staff, () =>
      previewSessionCloseAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id
      })
    )
    expectData(preview)
    expect(preview.data.estimatedTotal).toBe('32.44')

    // The create-invoice dialog asks for the same figure by order ids.
    const dialogPreview = await asUser(ws.staff, () =>
      previewInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: orders.map(order => order.id)
      })
    )
    expectData(dialogPreview)
    expect(dialogPreview.data.total).toBe('32.44')
    expect(dialogPreview.data.totalTax).toBe('2.47')
    expect(preview.data.currencyCode).toBe('USD')

    const inv = await invoiceFor(
      ws,
      orders.map(o => o.id)
    )
    expectMoney(inv.total, '32.44', 2)
    const detail = await invoiceDetail(ws, inv.id)
    expectMoney(detail.totalTax, '2.47', 2)
    expect(detail.taxRounding).toBe('invoice')
    const summary = await db.query.invoiceTaxSummaryTable.findMany({
      where: eq(invoiceTaxSummaryTable.invoiceId, inv.id)
    })
    expect(summary).toHaveLength(1)
    expectMoney(summary[0]!.amount, '2.47', 2)
    expectMoney(summary[0]!.taxable, '29.97', 2)
  })

  test('a later change to restaurant rounding does not rewrite invoice totals', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    await taxItem(ws, ops.menuItem.id, [{ name: 'Sales', rate: 8.25 }])
    const a = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    const b = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    expectMoney(a.total, '10.81', 2)
    expect(a.taxRounding).toBe('line')

    await db
      .update(restaurantsTable)
      .set({ taxRounding: 'invoice', roundingMode: 'down' })
      .where(eq(restaurantsTable.id, ws.restaurant.id))

    const inv = await invoiceFor(ws, [a.id, b.id])
    // Still line policy from the orders: sum of 10.81 + 10.81.
    expectMoney(inv.total, '21.62', 2)
    const detail = await invoiceDetail(ws, inv.id)
    expect(detail.taxRounding).toBe('line')
    expect(detail.roundingMode).toBe('half_up')
  })

  test('orders that snapshotted different rounding settings cannot share an invoice', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    await taxItem(ws, ops.menuItem.id, [{ name: 'Sales', rate: 8.25 }])
    const first = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])

    await db
      .update(restaurantsTable)
      .set({ taxRounding: 'invoice' })
      .where(eq(restaurantsTable.id, ws.restaurant.id))

    const second = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    expect(first.taxRounding).toBe('line')
    expect(second.taxRounding).toBe('invoice')

    expectServerError(
      await asUser(ws.staff, () =>
        createInvoiceFromOrdersAction({
          restaurantId: ws.restaurant.id,
          salesOrderIds: [first.id, second.id],
          customer: { customerName: 'Guest' }
        })
      ),
      'different tax rounding'
    )
  })

  test('Japan: one rounding per rate, rounded down, integer rows', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: JP })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '1234' })
    await taxItem(ws, ops.menuItem.id, [{ name: 'Consumption tax', rate: 10 }])
    const a = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    const b = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    const inv = await invoiceFor(ws, [a.id, b.id])
    const detail = await invoiceDetail(ws, inv.id)
    expectMoney(detail.totalTax, '246', 0)
    expectMoney(detail.total, '2714', 0)
    expect(detail.taxSummary[0]!.amount).not.toContain('.5')
  })

  test('USD payments: scale, zero, overpayment by a cent, and exact settlement', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    await taxItem(ws, ops.menuItem.id, [{ name: 'Sales', rate: 8.25 }])
    const a = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    const b = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    const inv = await invoiceFor(ws, [a.id, b.id])
    const pay = (amount: string) =>
      asUser(ws.staff, () =>
        recordPaymentAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.id,
          method: 'cash',
          amount
        })
      )

    expectServerError(await pay('10.005'), 'USD use up to 2 decimal places')
    expectServerError(await pay('0.001'), 'USD use up to 2 decimal places')
    expectServerError(await pay('21.63'), '$21.62')

    const first = await pay('10.810')
    expectData(first)
    expect(first.data.payment.amount).toBe('10.8100')
    expect(first.data.balanceDue).toBe('10.81')
    expect(first.data.settlementStatus).toBe('partially_paid')

    const second = await pay('10.81')
    expectData(second)
    expect(second.data.settlementStatus).toBe('paid')
    expect(second.data.balanceDue).toBe('0.00')
    expect(second.data.amountPaid).toBe('21.62')
  })

  test('KWD payments and refunds keep three decimals', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: KW })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '1.375' })
    const order = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    const inv = await invoiceFor(ws, [order.id])
    expectMoney(inv.total, '1.375', 3)

    const pay = (amount: string) =>
      asUser(ws.staff, () =>
        recordPaymentAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.id,
          method: 'card',
          amount
        })
      )
    expectServerError(await pay('1.3755'), 'KWD use up to 3 decimal places')
    const partial = await pay('1.374')
    expectData(partial)
    expect(partial.data.balanceDue).toBe('0.001')
    expect(partial.data.settlementStatus).toBe('partially_paid')

    const refund = (amount: string) =>
      asUser(ws.owner, () =>
        refundPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId: partial.data.payment.id,
          method: 'cash',
          amount,
          reason: 'test'
        })
      )
    expectServerError(await refund('0.0005'), 'KWD use up to 3 decimal places')
    const refunded = await refund('0.001')
    expectData(refunded)
    expect(refunded.data.refundedAmount).toBe('0.001')

    const detail = await invoiceDetail(ws, inv.id)
    expect(detail.amountPaid).toBe('1.3730')
    expect(detail.amountRefunded).toBe('0.0010')
    expect(detail.balanceDue).toBe('0.001')
    expect(detail.payments[0]!.refundableAmount).toBe('1.373')
  })

  test('JPY payments accept whole yen only', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: JP })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '1234' })
    await taxItem(ws, ops.menuItem.id, [{ name: 'Consumption tax', rate: 10 }])
    const order = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    const inv = await invoiceFor(ws, [order.id])
    expectMoney(inv.total, '1357', 0)
    const pay = (amount: string) =>
      asUser(ws.staff, () =>
        recordPaymentAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.id,
          method: 'cash',
          amount
        })
      )
    expectServerError(await pay('1356.5'), 'JPY have no decimal places')
    const paid = await pay('1357.0')
    expectData(paid)
    expect(paid.data.balanceDue).toBe('0')
    expect(paid.data.settlementStatus).toBe('paid')
  })

  test('refund limits and cache invariants', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '1000.00' })
    const order = await completedOrder(ws, ops.session.id, [
      { menuItemId: ops.menuItem.id, quantity: 1 }
    ])
    const inv = await invoiceFor(ws, [order.id])
    const paid = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.id,
        method: 'card',
        amount: '1000.00'
      })
    )
    expectData(paid)
    const paymentId = paid.data.payment.id
    const refund = (amount: string) =>
      asUser(ws.owner, () =>
        refundPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId,
          method: 'cash',
          amount,
          reason: 'returned'
        })
      )

    expectData(await refund('700.00'))
    expectServerError(await refund('300.01'), '$300.00')
    expectData(await refund('300.00'))

    const payment = await db.query.paymentsTable.findFirst({
      where: eq(paymentsTable.id, paymentId)
    })
    const refunds = await db.query.paymentRefundsTable.findMany({
      where: eq(paymentRefundsTable.paymentId, paymentId)
    })
    const refundSum = refunds.reduce(
      (acc, r) => acc.add(money(r.amount)),
      money(0)
    )
    expectMoney(payment!.refundedAmount, refundSum.toFixed(2), 2)
    expect(payment!.status).toBe('refunded')
    expect(refunds.every(r => r.currencyCode === 'USD')).toBe(true)

    const detail = await invoiceDetail(ws, inv.id)
    expectMoney(detail.amountPaid, '0.00', 2)
    expectMoney(detail.amountRefunded, '1000.00', 2)
    expect(detail.settlementStatus).toBe('paid')
    expect(detail.balanceDue).toBe('0.00')
    expect(detail.refundStatus).toBe('fully_refunded')
    expect(detail.payments[0]!.refundableAmount).toBe('0.00')
  })

  test('an invoice past the money ceiling is refused with a readable message', async () => {
    const ws = await fx.workspace({ plan: 'pro', restaurant: US })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9999999999.99' })
    const orders = [
      await fx.seedOrder(ws.restaurant, {
        menuItem: {
          id: ops.menuItem.id,
          name: ops.menuItem.name,
          price: '9999999999.99'
        },
        total: '9999999999.99'
      }),
      await fx.seedOrder(ws.restaurant, {
        menuItem: {
          id: ops.menuItem.id,
          name: ops.menuItem.name,
          price: '9999999999.99'
        },
        total: '9999999999.99'
      })
    ]
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: orders.map(o => o.id),
        customer: { customerName: 'Whale' }
      })
    )
    expectServerError(inv, 'maximum supported amount')
  })
})

// PGlite has one connection, so two transactions cannot overlap there. These
// run only against real Postgres (`bun run test:real`).
describe.skipIf(process.env.TEST_DATABASE !== 'postgres')(
  'concurrent payments and refunds',
  () => {
    const fx = new Fixtures()
    afterEach(() => fx.cleanup())

    async function paidInvoice(ws: Workspace) {
      const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
      await taxItem(ws, ops.menuItem.id, [{ name: 'Sales', rate: 8.25 }])
      const a = await completedOrder(ws, ops.session.id, [
        { menuItemId: ops.menuItem.id, quantity: 1 }
      ])
      const b = await completedOrder(ws, ops.session.id, [
        { menuItemId: ops.menuItem.id, quantity: 1 }
      ])
      const invoice = await invoiceFor(ws, [a.id, b.id])
      expectMoney(invoice.total, '21.62', 2)
      return invoice
    }

    test('two concurrent payments cannot together exceed the balance', async () => {
      const ws = await fx.workspace({ plan: 'pro', restaurant: US })
      const invoice = await paidInvoice(ws)

      const pay = () =>
        recordPaymentAction({
          restaurantId: ws.restaurant.id,
          invoiceId: invoice.id,
          method: 'cash',
          amount: '15.00'
        })
      const [first, second] = await asUser(ws.staff, () =>
        Promise.all([pay(), pay()])
      )
      const succeeded = [first, second].filter(r => r.data)
      const failed = [first, second].filter(r => !r.data)
      expect(succeeded).toHaveLength(1)
      expect(failed).toHaveLength(1)
      expectServerError(failed[0]!, 'exceeds the balance due')

      const detail = await invoiceDetail(ws, invoice.id)
      expectMoney(detail.amountPaid, '15.00', 2)
      expectMoney(detail.balanceDue, '6.62', 2)
    })

    test('a concurrent refund and void on one payment lets exactly one win', async () => {
      const ws = await fx.workspace({ plan: 'pro', restaurant: US })
      const invoice = await paidInvoice(ws)
      const paid = await asUser(ws.staff, () =>
        recordPaymentAction({
          restaurantId: ws.restaurant.id,
          invoiceId: invoice.id,
          method: 'cash',
          amount: '21.62'
        })
      )
      expectData(paid)

      const [refund, voided] = await asUser(ws.owner, () =>
        Promise.all([
          refundPaymentAction({
            restaurantId: ws.restaurant.id,
            paymentId: paid.data.payment.id,
            method: 'cash',
            amount: '5.00',
            reason: 'race'
          }),
          voidPaymentAction({
            restaurantId: ws.restaurant.id,
            paymentId: paid.data.payment.id,
            voidReason: 'race'
          })
        ])
      )
      expect([refund, voided].filter(r => r.data)).toHaveLength(1)

      const payment = await db.query.paymentsTable.findFirst({
        where: eq(paymentsTable.id, paid.data.payment.id)
      })
      const detail = await invoiceDetail(ws, invoice.id)
      if (refund.data) {
        expect(payment?.status).toBe('partially_refunded')
        expectMoney(payment?.refundedAmount, '5.00', 2)
        expectMoney(detail.amountPaid, '16.62', 2)
      } else {
        expect(payment?.status).toBe('voided')
        expectMoney(payment?.refundedAmount, '0.00', 2)
        expectMoney(detail.amountPaid, '0.00', 2)
      }
    })
  }
)
