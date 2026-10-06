import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import {
  closeTableSessionWithInvoiceAction,
  createInvoiceFromOrdersAction,
  getInvoiceByIdAction,
  getInvoicesAction,
  getUninvoicedOrdersAction,
  previewSessionCloseAction,
  recordPaymentAction,
  refundPaymentAction,
  voidInvoiceAction,
  voidPaymentAction
} from '~/app/(app)/actions/invoices'
import {
  MAX_PAYMENT_BACKDATE_DAYS,
  MAX_PAYMENT_FUTURE_DAYS
} from '~/lib/constants'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  expectValidationError,
  Fixtures
} from '../helpers'

describe('invoices', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('creates invoice from completed uninvoiced orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '250.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '250.00'
      },
      total: '250.00',
      customerName: 'Alice'
    })

    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: {
          customerName: 'Alice',
          customerPhone: '9999999999'
        }
      })
    )
    expectData(inv)
    expect(inv.data.invoiceNumber).toBeTruthy()
    expect(Number(inv.data.total)).toBe(250)

    const detail = await asUser(ws.staff, () =>
      getInvoiceByIdAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id
      })
    )
    expectData(detail)
    expect(detail.data.settlementStatus).toBe('unpaid')
    expect(detail.data.refundStatus).toBe('none')
    expect(detail.data.customerName).toBe('Alice')
    expect(detail.data.items.length).toBe(1)
    expect(Number(detail.data.balanceDue)).toBe(250)
  })

  test('zero-total invoice is paid on issue', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '0.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '0.00'
      },
      total: '0.00'
    })

    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Comp' }
      })
    )
    expectData(inv)

    const detail = await asUser(ws.staff, () =>
      getInvoiceByIdAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id
      })
    )
    expectData(detail)
    expect(detail.data.settlementStatus).toBe('paid')
    expect(Number(detail.data.balanceDue)).toBe(0)
  })

  test('cannot invoice pending or already-invoiced orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const pending = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      status: 'pending'
    })
    const completed = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      status: 'completed'
    })

    const badStatus = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [pending.id],
        customer: { customerName: 'X' }
      })
    )
    expectServerError(badStatus, 'completed')

    const first = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [completed.id],
        customer: { customerName: 'X' }
      })
    )
    expectData(first)

    const duplicate = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [completed.id],
        customer: { customerName: 'X' }
      })
    )
    expectServerError(duplicate, 'active invoice')
  })

  test('cannot invoice cancelled orders or mix restaurants', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const ops2 = await fx.ops(other.restaurant)

    const cancelled = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      },
      status: 'cancelled'
    })
    const foreign = await fx.seedOrder(other.restaurant, {
      menuItem: {
        id: ops2.menuItem.id,
        name: ops2.menuItem.name,
        price: ops2.menuItem.price
      },
      status: 'completed'
    })

    expectServerError(
      await asUser(ws.staff, () =>
        createInvoiceFromOrdersAction({
          restaurantId: ws.restaurant.id,
          salesOrderIds: [cancelled.id],
          customer: { customerName: 'X' }
        })
      ),
      'completed'
    )

    expectServerError(
      await asUser(ws.staff, () =>
        createInvoiceFromOrdersAction({
          restaurantId: ws.restaurant.id,
          salesOrderIds: [foreign.id],
          customer: { customerName: 'X' }
        })
      ),
      'not found'
    )
  })

  test('combines multiple completed orders onto one invoice', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const a = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      total: '100.00'
    })
    const b = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      total: '100.00'
    })

    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [a.id, b.id],
        customer: { customerName: 'Party' }
      })
    )
    expectData(inv)
    expect(Number(inv.data.total)).toBe(200)

    const uninvoiced = await asUser(ws.staff, () =>
      getUninvoicedOrdersAction({
        restaurantId: ws.restaurant.id,
        limit: 50
      })
    )
    expectData(uninvoiced)
    expect(uninvoiced.data.every(o => o.id !== a.id && o.id !== b.id)).toBe(
      true
    )
  })

  test('essentials plan cannot create invoices', async () => {
    const ws = await fx.workspace({ plan: 'essentials' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: ops.menuItem.price
      }
    })

    const result = await asUser(ws.owner, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'X' }
      })
    )
    expectServerError(result, 'invoicing')
  })

  test('partial and full payment updates settlement status', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '1000.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '1000.00'
      },
      total: '1000.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Pay' }
      })
    )
    expectData(inv)

    const partial = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'cash',
        amount: '400.00'
      })
    )
    expectData(partial)
    expect(partial.data.settlementStatus).toBe('partially_paid')
    expect(Number(partial.data.balanceDue)).toBe(600)

    const full = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'upi',
        amount: '600.00',
        paymentReference: 'UPI123'
      })
    )
    expectData(full)
    expect(full.data.settlementStatus).toBe('paid')
    expect(Number(full.data.balanceDue)).toBe(0)
  })

  test('blocks overpayment and payment on voided invoice', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      total: '100.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'X' }
      })
    )
    expectData(inv)

    expectServerError(
      await asUser(ws.staff, () =>
        recordPaymentAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.data.id,
          method: 'cash',
          amount: '100.01'
        })
      ),
      'balance due'
    )

    await asUser(ws.owner, () =>
      voidInvoiceAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        voidReason: 'mistake'
      })
    )

    expectServerError(
      await asUser(ws.staff, () =>
        recordPaymentAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.data.id,
          method: 'cash',
          amount: '10.00'
        })
      ),
      'issued'
    )
  })

  test('void mistaken payment restores unpaid settlement', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '500.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '500.00'
      },
      total: '500.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'X' }
      })
    )
    expectData(inv)

    const pay = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'cash',
        amount: '500.00'
      })
    )
    expectData(pay)

    const voided = await asUser(ws.owner, () =>
      voidPaymentAction({
        restaurantId: ws.restaurant.id,
        paymentId: pay.data.payment.id,
        voidReason: 'duplicate entry'
      })
    )
    expectData(voided)

    const detail = await asUser(ws.staff, () =>
      getInvoiceByIdAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id
      })
    )
    expectData(detail)
    expect(detail.data.settlementStatus).toBe('unpaid')
    expect(Number(detail.data.amountPaid)).toBe(0)
    expect(detail.data.refundStatus).toBe('none')
  })

  test('partial and full refunds update payment and invoice axes', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '1000.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '1000.00'
      },
      total: '1000.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Refundee' }
      })
    )
    expectData(inv)

    const pay = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'card',
        amount: '1000.00'
      })
    )
    expectData(pay)

    const partialRefund = await asUser(ws.owner, () =>
      refundPaymentAction({
        restaurantId: ws.restaurant.id,
        paymentId: pay.data.payment.id,
        method: 'cash',
        amount: '300.00',
        reason: 'item returned'
      })
    )
    expectData(partialRefund)
    expect(partialRefund.data.paymentStatus).toBe('partially_refunded')

    let detail = await asUser(ws.staff, () =>
      getInvoiceByIdAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id
      })
    )
    expectData(detail)
    expect(detail.data.settlementStatus).toBe('paid')
    expect(detail.data.refundStatus).toBe('partially_refunded')
    expect(Number(detail.data.amountPaid)).toBe(700)
    expect(Number(detail.data.amountRefunded)).toBe(300)
    expect(Number(detail.data.balanceDue)).toBe(0)

    expectServerError(
      await asUser(ws.staff, () =>
        recordPaymentAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.data.id,
          method: 'cash',
          amount: '300.00'
        })
      ),
      'balance due'
    )

    // cannot void payment once refunded
    expectServerError(
      await asUser(ws.owner, () =>
        voidPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId: pay.data.payment.id,
          voidReason: 'nope'
        })
      ),
      'refund'
    )

    // over-refund blocked
    expectServerError(
      await asUser(ws.owner, () =>
        refundPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId: pay.data.payment.id,
          method: 'cash',
          amount: '700.01',
          reason: 'too much'
        })
      ),
      'refundable'
    )

    const fullRefund = await asUser(ws.owner, () =>
      refundPaymentAction({
        restaurantId: ws.restaurant.id,
        paymentId: pay.data.payment.id,
        method: 'cash',
        amount: '700.00',
        reason: 'full return'
      })
    )
    expectData(fullRefund)
    expect(fullRefund.data.paymentStatus).toBe('refunded')

    detail = await asUser(ws.staff, () =>
      getInvoiceByIdAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id
      })
    )
    expectData(detail)
    expect(detail.data.settlementStatus).toBe('paid')
    expect(detail.data.refundStatus).toBe('fully_refunded')
    expect(Number(detail.data.amountPaid)).toBe(0)
    expect(Number(detail.data.amountRefunded)).toBe(1000)
    expect(Number(detail.data.balanceDue)).toBe(0)
  })

  test('refund on a part-paid invoice does not increase the remaining due', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '1000.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '1000.00'
      },
      total: '1000.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Part' }
      })
    )
    expectData(inv)

    const pay = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'cash',
        amount: '400.00'
      })
    )
    expectData(pay)
    expect(Number(pay.data.balanceDue)).toBe(600)

    const refund = await asUser(ws.owner, () =>
      refundPaymentAction({
        restaurantId: ws.restaurant.id,
        paymentId: pay.data.payment.id,
        method: 'cash',
        amount: '100.00',
        reason: 'goodwill'
      })
    )
    expectData(refund)

    const detail = await asUser(ws.staff, () =>
      getInvoiceByIdAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id
      })
    )
    expectData(detail)
    expect(detail.data.settlementStatus).toBe('partially_paid')
    expect(Number(detail.data.amountPaid)).toBe(300)
    expect(Number(detail.data.amountRefunded)).toBe(100)
    expect(Number(detail.data.balanceDue)).toBe(600)
  })

  test('cannot void invoice with completed payment; can after full refund', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      total: '100.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'X' }
      })
    )
    expectData(inv)

    const pay = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'cash',
        amount: '100.00'
      })
    )
    expectData(pay)

    expectServerError(
      await asUser(ws.owner, () =>
        voidInvoiceAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.data.id,
          voidReason: 'want void'
        })
      ),
      'Resolve all payments'
    )

    await asUser(ws.owner, () =>
      refundPaymentAction({
        restaurantId: ws.restaurant.id,
        paymentId: pay.data.payment.id,
        method: 'cash',
        amount: '100.00',
        reason: 'refund before void'
      })
    )

    const voided = await asUser(ws.owner, () =>
      voidInvoiceAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        voidReason: 'corrected bill'
      })
    )
    expectData(voided)

    const detail = await asUser(ws.staff, () =>
      getInvoiceByIdAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id
      })
    )
    expectData(detail)
    expect(detail.data.status).toBe('voided')
    // order released for re-invoice
    const uninvoiced = await asUser(ws.staff, () =>
      getUninvoicedOrdersAction({ restaurantId: ws.restaurant.id })
    )
    expectData(uninvoiced)
    expect(uninvoiced.data.some(o => o.id === order.id)).toBe(true)
  })

  test('session close creates invoice for remaining completed orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '80.00' })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '80.00'
      },
      sessionId: ops.session.id,
      tableId: ops.table.id,
      total: '80.00',
      customerName: 'Table guest'
    })

    const closed = await asUser(ws.staff, () =>
      closeTableSessionWithInvoiceAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        customer: { customerName: 'Table guest' }
      })
    )
    expectData(closed)
    expect(closed.data.invoice).toBeTruthy()
    expect(Number(closed.data.invoice!.total)).toBe(80)
    expect(closed.data.session.endedAt).toBeTruthy()
  })

  test('session close skips already-invoiced orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })
    const a = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '50.00'
      },
      sessionId: ops.session.id,
      total: '50.00'
    })
    const b = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '50.00'
      },
      sessionId: ops.session.id,
      total: '50.00'
    })

    await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [a.id],
        customer: { customerName: 'Manual' }
      })
    )

    const closed = await asUser(ws.staff, () =>
      closeTableSessionWithInvoiceAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        customer: { customerName: 'Rest' }
      })
    )
    expectData(closed)
    expect(closed.data.invoice).toBeTruthy()
    expect(Number(closed.data.invoice!.total)).toBe(50)

    const detail = await asUser(ws.staff, () =>
      getInvoiceByIdAction({
        restaurantId: ws.restaurant.id,
        invoiceId: closed.data.invoice!.id
      })
    )
    expectData(detail)
    expect(detail.data.orders.some(o => o.salesOrder.id === b.id)).toBe(true)
    expect(detail.data.orders.some(o => o.salesOrder.id === a.id)).toBe(false)
  })

  test('list invoices filters by settlement status', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '10.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '10.00'
      },
      total: '10.00'
    })
    await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'List' }
      })
    )

    const unpaid = await asUser(ws.staff, () =>
      getInvoicesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10,
        filters: { settlementStatus: ['unpaid'] }
      })
    )
    expectData(unpaid)
    expect(unpaid.data[1]).toBeGreaterThanOrEqual(1)
    expect(unpaid.data[0].every(i => i.settlementStatus === 'unpaid')).toBe(
      true
    )

    const searched = await asUser(ws.staff, () =>
      getInvoicesAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10,
        search: 'List'
      })
    )
    expectData(searched)
    expect(searched.data[0].every(i => i.customerName === 'List')).toBe(true)
    expect(searched.data[1]).toBeGreaterThanOrEqual(1)
  })

  test('anonymous cannot list invoices', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    expectServerError(
      await asAnonymous(() =>
        getInvoicesAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      ),
      'Unauthorized'
    )
  })

  test('uninvoiced orders list excludes already-invoiced completed orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '70.00' })
    const a = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '70.00'
      },
      total: '70.00',
      status: 'completed'
    })
    const b = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '70.00'
      },
      total: '70.00',
      status: 'completed'
    })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '70.00'
      },
      total: '70.00',
      status: 'pending'
    })

    const before = await asUser(ws.staff, () =>
      getUninvoicedOrdersAction({ restaurantId: ws.restaurant.id })
    )
    expectData(before)
    expect(before.data.some(o => o.id === a.id)).toBe(true)
    expect(before.data.some(o => o.id === b.id)).toBe(true)
    expect(before.data.every(o => o.id !== undefined)).toBe(true)

    expectData(
      await asUser(ws.staff, () =>
        createInvoiceFromOrdersAction({
          restaurantId: ws.restaurant.id,
          salesOrderIds: [a.id],
          customer: { customerName: 'A' }
        })
      )
    )

    const after = await asUser(ws.staff, () =>
      getUninvoicedOrdersAction({ restaurantId: ws.restaurant.id })
    )
    expectData(after)
    expect(after.data.some(o => o.id === a.id)).toBe(false)
    expect(after.data.some(o => o.id === b.id)).toBe(true)
  })

  test('uninvoiced orders search matches the customer name', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '45.00' })
    const named = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '45.00'
      },
      total: '45.00',
      status: 'completed',
      customerName: 'Priya Patel'
    })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '45.00'
      },
      total: '45.00',
      status: 'completed',
      customerName: 'Other Guest'
    })

    const list = await asUser(ws.staff, () =>
      getUninvoicedOrdersAction({
        restaurantId: ws.restaurant.id,
        search: 'Priya'
      })
    )
    expectData(list)
    expect(list.data.map(o => o.id)).toEqual([named.id])
  })

  test('cross-restaurant member cannot pay or refund another restaurant invoice', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '80.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '80.00'
      },
      total: '80.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Iso' }
      })
    )
    expectData(inv)

    expectServerError(
      await asUser(other.staff, () =>
        recordPaymentAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.data.id,
          method: 'cash',
          amount: '80.00'
        })
      )
    )

    // Also reject when attacker passes their own restaurantId with foreign invoice
    expectServerError(
      await asUser(other.staff, () =>
        recordPaymentAction({
          restaurantId: other.restaurant.id,
          invoiceId: inv.data.id,
          method: 'cash',
          amount: '80.00'
        })
      )
    )
  })

  test('multiple tenders (cash + upi) can fully settle an invoice', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '300.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '300.00'
      },
      total: '300.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Split' }
      })
    )
    expectData(inv)

    await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'cash',
        amount: '100.00'
      })
    )
    await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'upi',
        amount: '200.00',
        paymentReference: 'RRN999'
      })
    )

    const detail = await asUser(ws.staff, () =>
      getInvoiceByIdAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id
      })
    )
    expectData(detail)
    expect(detail.data.settlementStatus).toBe('paid')
    expect(detail.data.payments.length).toBe(2)
    expect(detail.data.payments.map(p => p.method).sort()).toEqual([
      'cash',
      'upi'
    ])
  })

  test('rejects zero/invalid payment amount', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '50.00'
      },
      total: '50.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'X' }
      })
    )
    expectData(inv)

    const zero = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'cash',
        amount: '0'
      })
    )
    // zod validation failure
    expect(zero?.validationErrors || zero?.serverError).toBeTruthy()
  })

  test('rejects payment dates outside the backdate and future windows', async () => {
    const fixedNow = new Date('2024-06-15T12:00:00.000Z')
    setSystemTime(fixedNow)
    try {
      const ws = await fx.workspace({ plan: 'pro' })
      const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })
      const order = await fx.seedOrder(ws.restaurant, {
        menuItem: {
          id: ops.menuItem.id,
          name: ops.menuItem.name,
          price: '50.00'
        },
        total: '50.00'
      })
      const inv = await asUser(ws.staff, () =>
        createInvoiceFromOrdersAction({
          restaurantId: ws.restaurant.id,
          salesOrderIds: [order.id],
          customer: { customerName: 'Dated' }
        })
      )
      expectData(inv)

      const msPerDay = 24 * 60 * 60 * 1000

      expectValidationError(
        await asUser(ws.staff, () =>
          recordPaymentAction({
            restaurantId: ws.restaurant.id,
            invoiceId: inv.data.id,
            method: 'cash',
            amount: '10.00',
            receivedAt: new Date(
              fixedNow.getTime() - (MAX_PAYMENT_BACKDATE_DAYS + 1) * msPerDay
            )
          })
        )
      )

      expectValidationError(
        await asUser(ws.staff, () =>
          recordPaymentAction({
            restaurantId: ws.restaurant.id,
            invoiceId: inv.data.id,
            method: 'cash',
            amount: '10.00',
            receivedAt: new Date(
              fixedNow.getTime() + (MAX_PAYMENT_FUTURE_DAYS + 1) * msPerDay
            )
          })
        )
      )

      const ok = await asUser(ws.staff, () =>
        recordPaymentAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.data.id,
          method: 'cash',
          amount: '10.00',
          receivedAt: fixedNow
        })
      )
      expectData(ok)
    } finally {
      setSystemTime()
    }
  })

  test('cannot void an already voided invoice', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '20.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '20.00'
      },
      total: '20.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'X' }
      })
    )
    expectData(inv)

    await asUser(ws.owner, () =>
      voidInvoiceAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        voidReason: 'first'
      })
    )

    expectServerError(
      await asUser(ws.owner, () =>
        voidInvoiceAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.data.id,
          voidReason: 'second'
        })
      ),
      'already voided'
    )
  })

  test('cannot refund a voided payment', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '75.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '75.00'
      },
      total: '75.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'X' }
      })
    )
    expectData(inv)

    const pay = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'cash',
        amount: '75.00'
      })
    )
    expectData(pay)

    await asUser(ws.owner, () =>
      voidPaymentAction({
        restaurantId: ws.restaurant.id,
        paymentId: pay.data.payment.id,
        voidReason: 'typo'
      })
    )

    expectServerError(
      await asUser(ws.owner, () =>
        refundPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId: pay.data.payment.id,
          method: 'cash',
          amount: '10.00',
          reason: 'nope'
        })
      ),
      'voided'
    )
  })

  test('rejects combining orders with different currencies', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const inr = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      total: '100.00',
      currencyCode: 'INR'
    })
    const usd = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      total: '100.00',
      currencyCode: 'USD'
    })

    expectServerError(
      await asUser(ws.staff, () =>
        createInvoiceFromOrdersAction({
          restaurantId: ws.restaurant.id,
          salesOrderIds: [inr.id, usd.id],
          customer: { customerName: 'FX' }
        })
      ),
      'currency'
    )
  })

  test('session close with differing customers requires explicit customer', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '30.00' })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '30.00'
      },
      sessionId: ops.session.id,
      total: '30.00',
      customerName: 'Alice',
      customerPhone: '1111111111'
    })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '30.00'
      },
      sessionId: ops.session.id,
      total: '30.00',
      customerName: 'Bob',
      customerPhone: '2222222222'
    })

    expectServerError(
      await asUser(ws.staff, () =>
        closeTableSessionWithInvoiceAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id
          // A missing customer should fail when the details differ.
        })
      ),
      'Customer details differ'
    )

    const closed = await asUser(ws.staff, () =>
      closeTableSessionWithInvoiceAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        customer: { customerName: 'Alice', customerPhone: '1111111111' }
      })
    )
    expectData(closed)
    expect(closed.data.invoice).toBeTruthy()
    expect(Number(closed.data.invoice!.total)).toBe(60)
  })

  test('re-invoice after void creates a new issued invoice', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '90.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '90.00'
      },
      total: '90.00'
    })

    const first = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'A' }
      })
    )
    expectData(first)

    await asUser(ws.owner, () =>
      voidInvoiceAction({
        restaurantId: ws.restaurant.id,
        invoiceId: first.data.id,
        voidReason: 'wrong customer'
      })
    )

    const second = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'B' }
      })
    )
    expectData(second)
    expect(second.data.id).not.toBe(first.data.id)
    expect(second.data.invoiceNumber).toBeTruthy()
  })

  test('previewSessionClose reports activeOrderCount for non-completed orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '40.00' })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '40.00'
      },
      sessionId: ops.session.id,
      status: 'preparing',
      total: '40.00'
    })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '40.00'
      },
      sessionId: ops.session.id,
      status: 'completed',
      total: '40.00'
    })

    const preview = await asUser(ws.staff, () =>
      previewSessionCloseAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id
      })
    )
    expectData(preview)
    expect(preview.data.activeOrderCount).toBeGreaterThan(0)
    expect(preview.data.billableOrders.length).toBe(1)
  })

  test('previewSessionClose sets customerDetailsDiffer when orders disagree', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '25.00' })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '25.00'
      },
      sessionId: ops.session.id,
      total: '25.00',
      customerName: 'Alice',
      customerPhone: '1111111111'
    })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '25.00'
      },
      sessionId: ops.session.id,
      total: '25.00',
      customerName: 'Bob',
      customerPhone: '2222222222'
    })

    const preview = await asUser(ws.staff, () =>
      previewSessionCloseAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id
      })
    )
    expectData(preview)
    expect(preview.data.customerDetailsDiffer).toBe(true)
    expect(preview.data.billableOrders.length).toBe(2)
    expect(preview.data.activeOrderCount).toBe(0)
  })

  test('cannot double-close an already-ended session', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '15.00' })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '15.00'
      },
      sessionId: ops.session.id,
      total: '15.00',
      customerName: 'Guest'
    })

    const first = await asUser(ws.staff, () =>
      closeTableSessionWithInvoiceAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        customer: { customerName: 'Guest' }
      })
    )
    expectData(first)
    expect(first.data.session.endedAt).toBeTruthy()

    expectServerError(
      await asUser(ws.staff, () =>
        closeTableSessionWithInvoiceAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id,
          customer: { customerName: 'Guest' }
        })
      ),
      'Active session not found'
    )
  })
})

describe('invoices security (IDOR, auth, scoping)', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('IDOR: cannot access invoice or payment with foreign ids under own restaurantId', async () => {
    const victim = await fx.workspace({ plan: 'pro' })
    const attacker = await fx.workspace({ plan: 'pro' })
    const vOps = await fx.ops(victim.restaurant, { menuPrice: '100.00' })
    const order = await fx.seedOrder(victim.restaurant, {
      menuItem: {
        id: vOps.menuItem.id,
        name: vOps.menuItem.name,
        price: '100.00'
      },
      total: '100.00'
    })
    const inv = await asUser(victim.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: victim.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Victim' }
      })
    )
    expectData(inv)
    const pay = await asUser(victim.staff, () =>
      recordPaymentAction({
        restaurantId: victim.restaurant.id,
        invoiceId: inv.data.id,
        method: 'cash',
        amount: '100.00'
      })
    )
    expectData(pay)

    expectServerError(
      await asUser(attacker.staff, () =>
        getInvoiceByIdAction({
          restaurantId: attacker.restaurant.id,
          invoiceId: inv.data.id
        })
      ),
      'not found'
    )
    expectServerError(
      await asUser(attacker.owner, () =>
        voidInvoiceAction({
          restaurantId: attacker.restaurant.id,
          invoiceId: inv.data.id,
          voidReason: 'idor'
        })
      ),
      'not found'
    )
    expectServerError(
      await asUser(attacker.owner, () =>
        voidPaymentAction({
          restaurantId: attacker.restaurant.id,
          paymentId: pay.data.payment.id,
          voidReason: 'idor'
        })
      ),
      'not found'
    )
    expectServerError(
      await asUser(attacker.owner, () =>
        refundPaymentAction({
          restaurantId: attacker.restaurant.id,
          paymentId: pay.data.payment.id,
          method: 'cash',
          amount: '10.00',
          reason: 'idor'
        })
      ),
      'not found'
    )

    const detail = await asUser(victim.staff, () =>
      getInvoiceByIdAction({
        restaurantId: victim.restaurant.id,
        invoiceId: inv.data.id
      })
    )
    expectData(detail)
    expect(detail.data.settlementStatus).toBe('paid')
  })

  test('staff can record payments but cannot void or refund them', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '500.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '500.00'
      },
      total: '500.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'X' }
      })
    )
    expectData(inv)

    const pay = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'card',
        amount: '500.00'
      })
    )
    expectData(pay)

    expectServerError(
      await asUser(ws.staff, () =>
        refundPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId: pay.data.payment.id,
          method: 'cash',
          amount: '500.00',
          reason: 'skimming'
        })
      ),
      'permission'
    )
    expectServerError(
      await asUser(ws.staff, () =>
        voidPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId: pay.data.payment.id,
          voidReason: 'hide it'
        })
      ),
      'permission'
    )
    expectServerError(
      await asUser(ws.staff, () =>
        voidInvoiceAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.data.id,
          voidReason: 'hide it'
        })
      ),
      'permission'
    )

    // The payment stands: nothing the staff member tried took effect.
    const detail = await asUser(ws.staff, () =>
      getInvoiceByIdAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id
      })
    )
    expectData(detail)
    expect(detail.data.settlementStatus).toBe('paid')
    expect(detail.data.payments[0]?.status).toBe('completed')
  })

  test('restaurant admin can void and refund payments', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '200.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '200.00'
      },
      total: '200.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'X' }
      })
    )
    expectData(inv)

    const pay = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'card',
        amount: '200.00'
      })
    )
    expectData(pay)

    const refund = await asUser(ws.admin, () =>
      refundPaymentAction({
        restaurantId: ws.restaurant.id,
        paymentId: pay.data.payment.id,
        method: 'cash',
        amount: '200.00',
        reason: 'order cancelled'
      })
    )
    expectData(refund)

    const voided = await asUser(ws.admin, () =>
      voidInvoiceAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        voidReason: 'order cancelled'
      })
    )
    expectData(voided)
  })

  test('cannot invoice foreign orders under own restaurantId', async () => {
    const victim = await fx.workspace({ plan: 'pro' })
    const attacker = await fx.workspace({ plan: 'pro' })
    const vOps = await fx.ops(victim.restaurant, { menuPrice: '50.00' })
    const foreignOrder = await fx.seedOrder(victim.restaurant, {
      menuItem: {
        id: vOps.menuItem.id,
        name: vOps.menuItem.name,
        price: '50.00'
      },
      total: '50.00'
    })
    expectServerError(
      await asUser(attacker.staff, () =>
        createInvoiceFromOrdersAction({
          restaurantId: attacker.restaurant.id,
          salesOrderIds: [foreignOrder.id],
          customer: { customerName: 'Thief' }
        })
      ),
      'not found'
    )
  })

  test('invoice list is scoped to the restaurant', async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })
    const aOps = await fx.ops(a.restaurant, { menuPrice: '10.00' })
    const bOps = await fx.ops(b.restaurant, { menuPrice: '20.00' })
    const aOrder = await fx.seedOrder(a.restaurant, {
      menuItem: {
        id: aOps.menuItem.id,
        name: aOps.menuItem.name,
        price: '10.00'
      },
      total: '10.00',
      customerName: 'Inv A'
    })
    const bOrder = await fx.seedOrder(b.restaurant, {
      menuItem: {
        id: bOps.menuItem.id,
        name: bOps.menuItem.name,
        price: '20.00'
      },
      total: '20.00',
      customerName: 'Inv B'
    })
    const aInv = await asUser(a.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: a.restaurant.id,
        salesOrderIds: [aOrder.id],
        customer: { customerName: 'Inv A' }
      })
    )
    expectData(aInv)
    const bInv = await asUser(b.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: b.restaurant.id,
        salesOrderIds: [bOrder.id],
        customer: { customerName: 'Inv B' }
      })
    )
    expectData(bInv)

    const list = await asUser(a.staff, () =>
      getInvoicesAction({ restaurantId: a.restaurant.id, page: 1, limit: 50 })
    )
    expectData(list)
    expect(list.data[0].some(i => i.id === aInv.data.id)).toBe(true)
    expect(list.data[0].some(i => i.id === bInv.data.id)).toBe(false)
  })

  test('outsider and anonymous cannot list uninvoiced orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '30.00' })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '30.00'
      },
      total: '30.00'
    })

    expectServerError(
      await asAnonymous(() =>
        getUninvoicedOrdersAction({ restaurantId: ws.restaurant.id })
      ),
      'Unauthorized'
    )

    expectServerError(
      await asUser(other.staff, () =>
        getUninvoicedOrdersAction({ restaurantId: ws.restaurant.id })
      )
    )

    // Own restaurantId with no membership on the victim still cannot leak
    // completed orders by probing the uninvoiced list alone.
    const outsiderList = await asUser(other.staff, () =>
      getUninvoicedOrdersAction({ restaurantId: other.restaurant.id })
    )
    expectData(outsiderList)
    expect(outsiderList.data.length).toBe(0)
  })
})

describe('invoice input validation', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('empty and oversized salesOrderIds arrays are rejected', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.staff, () =>
        createInvoiceFromOrdersAction({
          restaurantId: ws.restaurant.id,
          salesOrderIds: [],
          customer: { customerName: 'Nobody' }
        })
      )
    )
    expectValidationError(
      await asUser(ws.staff, () =>
        createInvoiceFromOrdersAction({
          restaurantId: ws.restaurant.id,
          salesOrderIds: Array.from({ length: 101 }, (_, i) => `order_${i}`),
          customer: { customerName: 'Flood' }
        })
      )
    )
  })

  test('empty void and refund reasons are rejected', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '40.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '40.00'
      },
      total: '40.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Pay' }
      })
    )
    expectData(inv)
    const pay = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'cash',
        amount: '40.00'
      })
    )
    expectData(pay)

    expectValidationError(
      await asUser(ws.owner, () =>
        voidPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId: pay.data.payment.id,
          voidReason: ''
        })
      )
    )
    expectValidationError(
      await asUser(ws.owner, () =>
        voidPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId: pay.data.payment.id,
          voidReason: '   '
        })
      )
    )
    expectValidationError(
      await asUser(ws.owner, () =>
        refundPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId: pay.data.payment.id,
          method: 'cash',
          amount: '10.00',
          reason: ''
        })
      )
    )
    expectValidationError(
      await asUser(ws.owner, () =>
        voidInvoiceAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.data.id,
          voidReason: ''
        })
      )
    )
  })

  test('payment amount rejects scientific notation and non-numeric junk', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '10.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '10.00'
      },
      total: '10.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Amt' }
      })
    )
    expectData(inv)

    for (const amount of ['1e2', '-5', 'abc', '10.123456789', '']) {
      expectValidationError(
        await asUser(ws.staff, () =>
          recordPaymentAction({
            restaurantId: ws.restaurant.id,
            invoiceId: inv.data.id,
            method: 'cash',
            amount
          })
        )
      )
    }
  })
})
