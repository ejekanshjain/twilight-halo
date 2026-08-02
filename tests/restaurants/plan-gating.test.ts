import { afterEach, describe, expect, test } from 'bun:test'
import {
  createInvoiceFromOrdersAction,
  recordPaymentAction,
  refundPaymentAction,
  voidInvoiceAction,
  voidPaymentAction
} from '~/app/(app)/actions/invoices'
import { createSessionOrderAction } from '~/app/(app)/actions/live-sessions'
import { updateRestaurantSettingsAction } from '~/app/(app)/actions/restaurants'
import {
  asUser,
  expectData,
  expectServerError,
  Fixtures,
  restaurantSettingsInput
} from '../helpers'

describe('plan gating & restaurant feature flags', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('essentials cannot enable ordering or payments in settings', async () => {
    const ws = await fx.workspace({ plan: 'essentials' })

    // Action catches plan-gate errors and returns null data
    const ordering = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, { enableOrdering: true })
      )
    )
    expect(ordering?.data ?? null).toBeNull()

    const payments = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, { enablePayment: true })
      )
    )
    expect(payments?.data ?? null).toBeNull()
  })

  test('pro can enable ordering and payment flags', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: false, enablePayment: false }
    })

    const result = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, {
          enableOrdering: true,
          enablePayment: true
        })
      )
    )
    expectData<NonNullable<(typeof result)['data']>>(result)
    expect(result.data.enableOrdering).toBe(true)
    expect(result.data.enablePayment).toBe(true)
  })

  test('staff session order respects monthly order quota', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: true }
    })
    await fx.updatePlan(ws.plan.id, { maxOrdersPerMonth: 1 })
    const ops = await fx.ops(ws.restaurant)

    const first = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        items: [{ menuItemId: ops.menuItem.id, quantity: 1 }]
      })
    )
    expectData(first)

    const second = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        items: [{ menuItemId: ops.menuItem.id, quantity: 1 }]
      })
    )
    expectServerError(second, 'monthly limit')
  })

  test('staff session order works on a plan without enableOrdering', async () => {
    // Ordering from /app is part of every plan: enableOrdering only gates the
    // public menu.
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: false }
    })
    await fx.updatePlan(ws.plan.id, { enableOrdering: false })
    const ops = await fx.ops(ws.restaurant)

    const order = await asUser(ws.staff, () =>
      createSessionOrderAction({
        restaurantId: ws.restaurant.id,
        sessionId: ops.session.id,
        items: [{ menuItemId: ops.menuItem.id, quantity: 1 }]
      })
    )
    expectData(order)
  })

  test('manual payment and refund require enableInvoicing plan flag', async () => {
    // Create invoice-ready data on pro, then strip invoicing from plan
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
        customer: { customerName: 'Gate' }
      })
    )
    expectData(inv)

    await fx.updatePlan(ws.plan.id, { enableInvoicing: false })

    expectServerError(
      await asUser(ws.staff, () =>
        recordPaymentAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.data.id,
          method: 'cash',
          amount: '50.00'
        })
      ),
      'invoicing'
    )

    // Re-enable to pay, then disable again for refund gate
    await fx.updatePlan(ws.plan.id, { enableInvoicing: true })
    const pay = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'cash',
        amount: '100.00'
      })
    )
    expectData(pay)

    await fx.updatePlan(ws.plan.id, { enableInvoicing: false })
    expectServerError(
      await asUser(ws.owner, () =>
        refundPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId: pay.data.payment.id,
          method: 'cash',
          amount: '10.00',
          reason: 'test'
        })
      ),
      'invoicing'
    )
  })

  test('outsider (non-member) cannot create invoices or place session orders', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '40.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '40.00'
      },
      total: '40.00'
    })

    expectServerError(
      await asUser(other.owner, () =>
        createInvoiceFromOrdersAction({
          restaurantId: ws.restaurant.id,
          salesOrderIds: [order.id],
          customer: { customerName: 'Intruder' }
        })
      )
    )

    expectServerError(
      await asUser(other.staff, () =>
        createSessionOrderAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id,
          items: [{ menuItemId: ops.menuItem.id, quantity: 1 }]
        })
      )
    )
  })
})

describe('feature gating: void payment and void invoice', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('void invoice and void payment require enableInvoicing', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '60.00' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '60.00'
      },
      total: '60.00'
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Gate' }
      })
    )
    expectData(inv)
    const pay = await asUser(ws.staff, () =>
      recordPaymentAction({
        restaurantId: ws.restaurant.id,
        invoiceId: inv.data.id,
        method: 'cash',
        amount: '20.00'
      })
    )
    expectData(pay)

    await fx.updatePlan(ws.plan.id, { enableInvoicing: false })

    expectServerError(
      await asUser(ws.owner, () =>
        voidPaymentAction({
          restaurantId: ws.restaurant.id,
          paymentId: pay.data.payment.id,
          voidReason: 'gate'
        })
      ),
      'invoicing'
    )
    expectServerError(
      await asUser(ws.owner, () =>
        voidInvoiceAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.data.id,
          voidReason: 'gate'
        })
      ),
      'invoicing'
    )
  })
})
