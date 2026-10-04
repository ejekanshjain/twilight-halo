import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import {
  createInvoiceFromOrdersAction,
  recordPaymentAction
} from '~/app/(app)/actions/invoices'
import { db } from '~/db'
import {
  cartItemsTable,
  cartsTable,
  feedbacksTable,
  invoiceTaxSummaryTable,
  invoicesTable,
  menuItemsTable,
  orderReviewsTable,
  paymentsTable,
  plansTable,
  restaurantChargesTable,
  restaurantTablesTable,
  restaurantThemeGenerationCountsTable,
  salesOrderChargesTable,
  salesOrderItemTaxRatesTable,
  salesOrderItemsTable,
  salesOrdersTable,
  taxClassesTable,
  userMenuImportCountsTable,
  userTrialCountsTable
} from '~/db/schema'
import { Fixtures, asUser, expectData } from '../helpers'

/**
 * Run a Drizzle query and assert the database refused it.
 *
 * Query builders are thenables rather than real promises, so `.rejects` does
 * not accept them directly.
 */
const expectRejected = async (query: { execute: () => Promise<unknown> }) => {
  let rejected = false
  try {
    await query.execute()
  } catch {
    rejected = true
  }
  expect(rejected).toBe(true)
}

// These invariants live in CHECK constraints rather than Zod, so every write
// here goes straight to the database and bypasses the action layer.
describe('database CHECK constraints', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('rejects a rating outside 1-5 on reviews and feedback', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      }
    })

    const review = (rating: number) =>
      db.insert(orderReviewsTable).values({
        salesOrderId: order.id,
        restaurantId: ws.restaurant.id,
        rating
      })

    await expectRejected(review(99))
    await expectRejected(review(0))
    await expectRejected(review(-1))

    await expectRejected(
      db.insert(feedbacksTable).values({
        userId: ws.owner.id,
        restaurantId: ws.restaurant.id,
        rating: 6
      })
    )

    // The boundary values stay valid.
    await review(5)
    await db.insert(feedbacksTable).values({
      userId: ws.owner.id,
      restaurantId: ws.restaurant.id,
      rating: 1
    })
  })

  test('rejects a non-positive quantity on cart and order lines', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      }
    })

    const [cart] = await db
      .insert(cartsTable)
      .values({
        restaurantId: ws.restaurant.id,
        tableId: ops.table.id
      })
      .returning()

    const cartItem = (quantity: number) =>
      db.insert(cartItemsTable).values({
        cartId: cart!.id,
        menuItemId: ops.menuItem.id,
        quantity
      })

    await expectRejected(cartItem(0))
    await expectRejected(cartItem(-3))
    await cartItem(2)

    await expectRejected(
      db
        .update(salesOrderItemsTable)
        .set({ quantity: 0 })
        .where(eq(salesOrderItemsTable.salesOrderId, order.id))
    )
  })

  test('rejects negative money on orders, menu items, invoices, and payments', async () => {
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

    // A negative total is what makes deriveSettlementStatus report 'paid'.
    await expectRejected(
      db
        .update(salesOrdersTable)
        .set({ total: '-500' })
        .where(eq(salesOrdersTable.id, order.id))
    )

    await expectRejected(
      db
        .update(menuItemsTable)
        .set({ price: '-1' })
        .where(eq(menuItemsTable.id, ops.menuItem.id))
    )

    await expectRejected(
      db
        .update(menuItemsTable)
        .set({ price: '200', compareAtPrice: '150' })
        .where(eq(menuItemsTable.id, ops.menuItem.id))
    )

    // Equal is allowed; null clears the compare-at without failing the CHECK.
    await db
      .update(menuItemsTable)
      .set({ price: '200', compareAtPrice: '200' })
      .where(eq(menuItemsTable.id, ops.menuItem.id))
    await db
      .update(menuItemsTable)
      .set({ price: '200', compareAtPrice: '250' })
      .where(eq(menuItemsTable.id, ops.menuItem.id))
    await db
      .update(menuItemsTable)
      .set({ compareAtPrice: null })
      .where(eq(menuItemsTable.id, ops.menuItem.id))

    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Checks' }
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

    await expectRejected(
      db
        .update(invoicesTable)
        .set({ amountPaid: '-100' })
        .where(eq(invoicesTable.id, inv.data.id))
    )

    await expectRejected(
      db
        .update(paymentsTable)
        .set({ amount: '-100' })
        .where(eq(paymentsTable.id, pay.data.payment.id))
    )
  })

  test('rejects a refunded amount larger than the payment', async () => {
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
        customer: { customerName: 'Refund Cap' }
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

    await expectRejected(
      db
        .update(paymentsTable)
        .set({ refundedAmount: '100.01' })
        .where(eq(paymentsTable.id, pay.data.payment.id))
    )

    // Equal is allowed: a full refund.
    await db
      .update(paymentsTable)
      .set({ refundedAmount: '100.00' })
      .where(eq(paymentsTable.id, pay.data.payment.id))
  })

  test('rejects negative taxable bases and tax amounts on tax rows', async () => {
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
    const item = await db.query.salesOrderItemsTable.findFirst({
      where: eq(salesOrderItemsTable.salesOrderId, order.id),
      columns: { id: true }
    })
    if (!item) throw new Error('Order line missing')

    const taxRow = (taxable: string, amount: string) =>
      db.insert(salesOrderItemTaxRatesTable).values({
        salesOrderItemId: item.id,
        sortOrder: 0,
        name: 'GST',
        rate: '5',
        exemptionType: 'none',
        exemptionValue: '0',
        taxable,
        amount
      })
    await expectRejected(taxRow('-100.00', '5.00'))
    await expectRejected(taxRow('100.00', '-5.00'))
    await taxRow('100.00', '5.00')

    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Checks' }
      })
    )
    expectData(inv)

    const summaryRow = (taxable: string, amount: string) =>
      db.insert(invoiceTaxSummaryTable).values({
        invoiceId: inv.data.id,
        sortOrder: 9,
        name: 'GST',
        rate: '5',
        taxable,
        amount
      })
    await expectRejected(summaryRow('-100.00', '5.00'))
    await expectRejected(summaryRow('100.00', '-5.00'))
    await expectRejected(
      db.insert(invoiceTaxSummaryTable).values({
        invoiceId: inv.data.id,
        sortOrder: 10,
        name: 'GST',
        rate: '-5',
        taxable: '100.00',
        amount: '0'
      })
    )
    await summaryRow('100.00', '5.00')
  })

  test('rejects negative counts and a non-positive table capacity', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)

    // -1 is the "unlimited" sentinel the quota assertions read, so it has to
    // survive. Anything below it is a mistake.
    await db
      .update(plansTable)
      .set({ maxTables: -1 })
      .where(eq(plansTable.id, ws.plan.id))
    await expectRejected(
      db
        .update(plansTable)
        .set({ maxTables: -2 })
        .where(eq(plansTable.id, ws.plan.id))
    )
    // capacity is nullable, so NULL passes while 0 does not.
    await expectRejected(
      db
        .update(restaurantTablesTable)
        .set({ capacity: 0 })
        .where(eq(restaurantTablesTable.id, ops.table.id))
    )
    await db
      .update(restaurantTablesTable)
      .set({ capacity: null })
      .where(eq(restaurantTablesTable.id, ops.table.id))

    await expectRejected(
      db.insert(userTrialCountsTable).values({
        userId: ws.owner.id,
        trialCount: -1
      })
    )
    await expectRejected(
      db.insert(restaurantThemeGenerationCountsTable).values({
        restaurantId: ws.restaurant.id,
        generationCount: -1
      })
    )
    await expectRejected(
      db.insert(userMenuImportCountsTable).values({
        userId: ws.owner.id,
        importCount: -1
      })
    )
  })

  test('rejects a taxable row with no tax class, and an untaxed row with one', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant)
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      }
    })

    const [taxClass] = await db
      .insert(taxClassesTable)
      .values({ restaurantId: ws.restaurant.id, name: 'GST 5%' })
      .returning({ id: taxClassesTable.id })
    if (!taxClass) throw new Error('Failed to create tax class')

    await expectRejected(
      db
        .update(menuItemsTable)
        .set({ isTaxable: true, taxClassId: null })
        .where(eq(menuItemsTable.id, ops.menuItem.id))
    )
    await expectRejected(
      db
        .update(menuItemsTable)
        .set({ isTaxable: false, taxClassId: taxClass.id })
        .where(eq(menuItemsTable.id, ops.menuItem.id))
    )
    await db
      .update(menuItemsTable)
      .set({ isTaxable: true, taxClassId: taxClass.id })
      .where(eq(menuItemsTable.id, ops.menuItem.id))

    await expectRejected(
      db
        .update(salesOrderItemsTable)
        .set({ isTaxable: true, taxClassId: null })
        .where(eq(salesOrderItemsTable.salesOrderId, order.id))
    )
    await db
      .update(salesOrderItemsTable)
      .set({ isTaxable: true, taxClassId: taxClass.id })
      .where(eq(salesOrderItemsTable.salesOrderId, order.id))
  })

  test('rejects negative money and mismatched tax flags on charges', async () => {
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

    const [taxClass] = await db
      .insert(taxClassesTable)
      .values({ restaurantId: ws.restaurant.id, name: 'Service tax' })
      .returning({ id: taxClassesTable.id })
    if (!taxClass) throw new Error('Failed to create tax class')

    const [charge] = await db
      .insert(restaurantChargesTable)
      .values({
        restaurantId: ws.restaurant.id,
        name: 'Service charge',
        type: 'percentage',
        value: '10',
        apply: 'before_tax'
      })
      .returning({ id: restaurantChargesTable.id })
    if (!charge) throw new Error('Failed to create charge')

    await expectRejected(
      db
        .update(restaurantChargesTable)
        .set({ value: '-10' })
        .where(eq(restaurantChargesTable.id, charge.id))
    )

    const [applied] = await db
      .insert(salesOrderChargesTable)
      .values({
        salesOrderId: order.id,
        chargeId: charge.id,
        sortOrder: 0,
        name: 'Service charge',
        type: 'percentage',
        value: '10',
        apply: 'before_tax',
        isTaxable: false,
        taxCalculationType: 'exclusive',
        amount: '10.00',
        subtotal: '10.00',
        totalTax: '0.00',
        total: '10.00'
      })
      .returning({ id: salesOrderChargesTable.id })
    if (!applied) throw new Error('Failed to apply charge')

    for (const column of [
      'amount',
      'subtotal',
      'totalTax',
      'total',
      'value'
    ] as const) {
      await expectRejected(
        db
          .update(salesOrderChargesTable)
          .set({ [column]: '-1' })
          .where(eq(salesOrderChargesTable.id, applied.id))
      )
    }

    // A taxed charge names its class; an untaxed one names none.
    await expectRejected(
      db
        .update(salesOrderChargesTable)
        .set({ isTaxable: true, taxClassId: null })
        .where(eq(salesOrderChargesTable.id, applied.id))
    )
    await expectRejected(
      db
        .update(salesOrderChargesTable)
        .set({ isTaxable: false, taxClassId: taxClass.id })
        .where(eq(salesOrderChargesTable.id, applied.id))
    )
    await db
      .update(salesOrderChargesTable)
      .set({ isTaxable: true, taxClassId: taxClass.id })
      .where(eq(salesOrderChargesTable.id, applied.id))

    for (const column of ['chargeSubtotal', 'chargeTotalTax'] as const) {
      await expectRejected(
        db
          .update(salesOrdersTable)
          .set({ [column]: '-1' })
          .where(eq(salesOrdersTable.id, order.id))
      )
    }
  })
})
