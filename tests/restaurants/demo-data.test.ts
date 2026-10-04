import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { and, eq, inArray, isNull } from 'drizzle-orm'
import {
  deleteDemoDataAction,
  generateDemoDataAction
} from '~/app/(app)/actions/demo-data'
import { db } from '~/db'
import {
  guestSessionsTable,
  invoicesTable,
  paymentsTable,
  restaurantChargesTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  salesOrderChargesTable,
  salesOrderItemAddOnsTable,
  salesOrderItemsTable,
  salesOrdersTable
} from '~/db/schema'
import { currencyDigits } from '~/lib/currency'
import { DEMO_DAYS, DEMO_LIVE_SESSIONS } from '~/lib/demo-data/content'
import { deriveRefundStatus, deriveSettlementStatus } from '~/lib/invoices'
import { money, moneyString } from '~/lib/money'
import { startOfDaysAgoInTimeZone } from '~/lib/timezone'
import { asUser, expectData, expectServerError, Fixtures } from '../helpers'

/** Extra dining tables, so the generator has free ones for live sessions. */
async function addTables(restaurantId: string, count: number) {
  await db.insert(restaurantTablesTable).values(
    Array.from({ length: count }, (_, index) => ({
      restaurantId,
      name: `Demo table ${index + 1}`,
      slug: `demo-table-${index + 1}`,
      capacity: 4
    }))
  )
}

function demoOrders(restaurantId: string) {
  return db
    .select()
    .from(salesOrdersTable)
    .where(
      and(
        eq(salesOrdersTable.restaurantId, restaurantId),
        eq(salesOrdersTable.isDemo, true)
      )
    )
}

describe('demo data', () => {
  const fx = new Fixtures()

  afterEach(async () => {
    await fx.cleanup()
    // Guest records carry no restaurant, so the restaurant cascade misses them.
    await db
      .delete(guestSessionsTable)
      .where(eq(guestSessionsTable.isDemo, true))
    setSystemTime()
  })

  test('generates trading across the configured days', async () => {
    setSystemTime(new Date('2026-03-18T09:30:00Z'))

    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '250.00' })
    await addTables(ws.restaurant.id, 5)

    const result = await asUser(ws.owner, () =>
      generateDemoDataAction({ restaurantId: ws.restaurant.id })
    )
    expectData<{
      orders: number
      invoices: number
      payments: number
      liveSessions: number
    }>(result)

    expect(result.data.orders).toBeGreaterThan(DEMO_DAYS)
    expect(result.data.invoices).toBeGreaterThan(0)
    expect(result.data.payments).toBeGreaterThan(0)
    expect(result.data.liveSessions).toBe(DEMO_LIVE_SESSIONS)

    const orders = await demoOrders(ws.restaurant.id)
    expect(orders.length).toBe(result.data.orders)

    // Every order stays inside the local recording window.
    const windowStart = startOfDaysAgoInTimeZone(
      new Date(),
      ws.restaurant.timezone,
      DEMO_DAYS - 1
    )
    for (const order of orders) {
      expect(order.createdAt.getTime()).toBeGreaterThanOrEqual(
        windowStart.getTime()
      )
      expect(order.createdAt.getTime()).toBeLessThanOrEqual(Date.now())
      expect(order.currencyCode).toBe(ws.restaurant.currencyCode)
    }

    const days = new Set(
      orders.map(order => order.createdAt.toISOString().slice(0, 10))
    )
    expect(days.size).toBeGreaterThanOrEqual(DEMO_DAYS - 1)

    const statuses = new Set(orders.map(order => order.status))
    expect(statuses.has('completed')).toBe(true)
    expect(
      (['pending', 'preparing', 'ready'] as const).some(status =>
        statuses.has(status)
      )
    ).toBe(true)

    // Lines only ever reference this restaurant's own menu.
    const lines = await db
      .select({ menuItemId: salesOrderItemsTable.menuItemId })
      .from(salesOrderItemsTable)
      .where(
        inArray(
          salesOrderItemsTable.salesOrderId,
          orders.map(order => order.id)
        )
      )
    expect(lines.length).toBeGreaterThan(0)
    for (const line of lines) expect(line.menuItemId).toBe(ops.menuItem.id)

    const live = await db
      .select()
      .from(restaurantTableSessionsTable)
      .where(
        and(
          eq(restaurantTableSessionsTable.restaurantId, ws.restaurant.id),
          eq(restaurantTableSessionsTable.isDemo, true),
          isNull(restaurantTableSessionsTable.endedAt)
        )
      )
    expect(live.length).toBe(DEMO_LIVE_SESSIONS)
  })

  test('every generated invoice agrees with its own payments', async () => {
    setSystemTime(new Date('2026-03-18T09:30:00Z'))

    const ws = await fx.workspace({ plan: 'pro' })
    await fx.ops(ws.restaurant, { menuPrice: '250.00' })
    await addTables(ws.restaurant.id, 5)

    const result = await asUser(ws.owner, () =>
      generateDemoDataAction({ restaurantId: ws.restaurant.id })
    )
    expectData(result)

    const invoices = await db
      .select()
      .from(invoicesTable)
      .where(
        and(
          eq(invoicesTable.restaurantId, ws.restaurant.id),
          eq(invoicesTable.isDemo, true)
        )
      )
    expect(invoices.length).toBeGreaterThan(0)

    for (const invoice of invoices) {
      // Every generated invoice closes a table session, as the app's own
      // session-close flow does.
      expect(invoice.sessionId).not.toBeNull()

      const digits = currencyDigits(invoice.currencyCode)
      const payments = await db
        .select()
        .from(paymentsTable)
        .where(eq(paymentsTable.invoiceId, invoice.id))

      let paid = money(0)
      let refunded = money(0)
      for (const payment of payments) {
        if (payment.status === 'voided') continue
        paid = paid.add(money(payment.amount).sub(payment.refundedAmount))
        refunded = refunded.add(money(payment.refundedAmount))
      }

      expect(moneyString(invoice.amountRefunded, digits)).toBe(
        moneyString(refunded, digits)
      )
      expect(invoice.refundStatus).toBe(
        deriveRefundStatus(
          moneyString(paid, digits),
          moneyString(refunded, digits),
          digits
        )
      )

      if (invoice.status === 'voided') {
        // Voiding clears the net paid and releases the orders.
        expect(moneyString(invoice.amountPaid, digits)).toBe(
          moneyString(0, digits)
        )
        expect(
          payments.some(
            payment =>
              payment.status === 'completed' ||
              payment.status === 'partially_refunded'
          )
        ).toBe(false)
        continue
      }

      expect(moneyString(invoice.amountPaid, digits)).toBe(
        moneyString(paid, digits)
      )
      expect(invoice.settlementStatus).toBe(
        deriveSettlementStatus(
          invoice.total,
          moneyString(paid, digits),
          digits,
          moneyString(refunded, digits)
        )
      )
    }
  })

  test('orders carry the restaurant charges for their source, and delete takes them too', async () => {
    setSystemTime(new Date('2026-03-18T09:30:00Z'))

    const ws = await fx.workspace({ plan: 'pro' })
    await fx.ops(ws.restaurant, { menuPrice: '250.00' })
    await addTables(ws.restaurant.id, 5)
    await db.insert(restaurantChargesTable).values([
      {
        restaurantId: ws.restaurant.id,
        name: 'Service charge',
        type: 'percentage',
        value: '10',
        autoApplyQr: true,
        autoApplyStaff: true
      },
      {
        restaurantId: ws.restaurant.id,
        name: 'Hand-added fee',
        type: 'flat',
        value: '30.00'
      }
    ])

    expectData(
      await asUser(ws.owner, () =>
        generateDemoDataAction({ restaurantId: ws.restaurant.id })
      )
    )

    const orders = await demoOrders(ws.restaurant.id)
    const charges = await db
      .select()
      .from(salesOrderChargesTable)
      .where(
        inArray(
          salesOrderChargesTable.salesOrderId,
          orders.map(order => order.id)
        )
      )
    expect(new Set(charges.map(charge => charge.name))).toEqual(
      new Set(['Service charge'])
    )

    for (const order of orders) {
      const digits = currencyDigits(order.currencyCode)
      expect(moneyString(order.subTotal, digits)).toBe(
        moneyString(money(order.itemSubtotal).add(order.chargeSubtotal), digits)
      )
      // Guests cannot take a charge off, so every QR order carries it.
      if (order.source === 'qr') {
        expect(charges.some(charge => charge.salesOrderId === order.id)).toBe(
          true
        )
      }
    }

    expectData(
      await asUser(ws.owner, () =>
        deleteDemoDataAction({ restaurantId: ws.restaurant.id })
      )
    )
    const left = await db
      .select({ id: salesOrderChargesTable.id })
      .from(salesOrderChargesTable)
      .where(
        inArray(
          salesOrderChargesTable.salesOrderId,
          orders.map(order => order.id)
        )
      )
    expect(left).toEqual([])
  })

  test('orders add-ons only for items that offer them', async () => {
    setSystemTime(new Date('2026-03-18T09:30:00Z'))

    const withAddOn = await fx.workspace({ plan: 'pro' })
    const withAddOnOps = await fx.ops(withAddOn.restaurant, {
      menuPrice: '100.00'
    })
    await fx.addOnGroups(withAddOnOps.menuItem.id, [
      {
        name: 'Size',
        isRequired: true,
        minSelections: 1,
        maxSelections: 1,
        options: [{ name: 'Regular', price: '0.00' }]
      }
    ])

    const plain = await fx.workspace({ plan: 'pro' })
    await fx.ops(plain.restaurant, { menuPrice: '100.00' })

    for (const ws of [withAddOn, plain]) {
      const result = await asUser(ws.owner, () =>
        generateDemoDataAction({ restaurantId: ws.restaurant.id })
      )
      expectData(result)
    }

    const countAddOns = async (restaurantId: string) => {
      const orders = await demoOrders(restaurantId)
      const lines = await db
        .select({ id: salesOrderItemsTable.id })
        .from(salesOrderItemsTable)
        .where(
          inArray(
            salesOrderItemsTable.salesOrderId,
            orders.map(order => order.id)
          )
        )
      const addOns = await db
        .select({ id: salesOrderItemAddOnsTable.id })
        .from(salesOrderItemAddOnsTable)
        .where(
          inArray(
            salesOrderItemAddOnsTable.salesOrderItemId,
            lines.map(line => line.id)
          )
        )
      return { lines: lines.length, addOns: addOns.length }
    }

    // The required group means every line carries exactly one add-on.
    const required = await countAddOns(withAddOn.restaurant.id)
    expect(required.lines).toBeGreaterThan(0)
    expect(required.addOns).toBe(required.lines)

    // An item with no add-on groups never gets one.
    const none = await countAddOns(plain.restaurant.id)
    expect(none.lines).toBeGreaterThan(0)
    expect(none.addOns).toBe(0)
  })

  test('skips invoices and payments when the plan has no invoicing', async () => {
    setSystemTime(new Date('2026-03-18T09:30:00Z'))

    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { enableInvoicing: false })
    await fx.ops(ws.restaurant, { menuPrice: '120.00' })
    await addTables(ws.restaurant.id, 5)

    const result = await asUser(ws.owner, () =>
      generateDemoDataAction({ restaurantId: ws.restaurant.id })
    )
    expectData<{ orders: number; invoices: number; payments: number }>(result)

    expect(result.data.orders).toBeGreaterThan(0)
    expect(result.data.invoices).toBe(0)
    expect(result.data.payments).toBe(0)
  })

  test('delete removes generated rows and keeps real ones', async () => {
    setSystemTime(new Date('2026-03-18T09:30:00Z'))

    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '250.00' })
    await addTables(ws.restaurant.id, 5)

    const realOrder = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '250.00'
      },
      tableId: ops.table.id,
      sessionId: ops.session.id,
      customerName: 'Real Guest'
    })

    await asUser(ws.owner, () =>
      generateDemoDataAction({ restaurantId: ws.restaurant.id })
    )
    expect((await demoOrders(ws.restaurant.id)).length).toBeGreaterThan(0)

    const removal = await asUser(ws.owner, () =>
      deleteDemoDataAction({ restaurantId: ws.restaurant.id })
    )
    expectData<{ orders: number; invoices: number }>(removal)
    expect(removal.data.orders).toBeGreaterThan(0)

    expect(await demoOrders(ws.restaurant.id)).toEqual([])

    const remaining = await db
      .select({ id: salesOrdersTable.id })
      .from(salesOrdersTable)
      .where(eq(salesOrdersTable.restaurantId, ws.restaurant.id))
    expect(remaining).toEqual([{ id: realOrder.id }])

    const sessions = await db
      .select({ id: restaurantTableSessionsTable.id })
      .from(restaurantTableSessionsTable)
      .where(eq(restaurantTableSessionsTable.restaurantId, ws.restaurant.id))
    expect(sessions).toEqual([{ id: ops.session.id }])

    const invoices = await db
      .select({ id: invoicesTable.id })
      .from(invoicesTable)
      .where(eq(invoicesTable.restaurantId, ws.restaurant.id))
    expect(invoices).toEqual([])
  })

  test('only the owner can generate or delete sample data', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.ops(ws.restaurant, { menuPrice: '100.00' })

    for (const user of [ws.admin, ws.staff]) {
      expectServerError(
        await asUser(user, () =>
          generateDemoDataAction({ restaurantId: ws.restaurant.id })
        )
      )
      expectServerError(
        await asUser(user, () =>
          deleteDemoDataAction({ restaurantId: ws.restaurant.id })
        )
      )
    }
  })
})
