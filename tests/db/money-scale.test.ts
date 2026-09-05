import { afterEach, describe, expect, test } from 'bun:test'
import { eq, sql } from 'drizzle-orm'
import {
  createInvoiceFromOrdersAction,
  recordPaymentAction,
  refundPaymentAction
} from '~/app/(app)/actions/invoices'
import { createSessionOrderAction } from '~/app/(app)/actions/live-sessions'
import { upsertTaxClassAction } from '~/app/(app)/actions/tax-classes'
import { db } from '~/db'
import { menuItemsTable, salesOrdersTable } from '~/db/schema'
import { currencyDigits } from '~/lib/currency'
import { isAtScale } from '~/lib/money'
import { asUser, expectData, Fixtures } from '../helpers'

const toRows = <T>(result: unknown): T[] =>
  Array.isArray(result)
    ? (result as T[])
    : ((result as { rows: T[] }).rows ?? [])

/**
 * Every money column, with the join that reaches the owning restaurant so the
 * currency's digits are known. Add a table here when it gains money columns.
 */
const MONEY_TABLES: { table: string; columns: string[]; join: string }[] = [
  {
    table: 'menu_items',
    columns: ['price', 'compare_at_price'],
    join: 'JOIN restaurants r ON r.id = t.restaurant_id'
  },
  {
    table: 'menu_item_add_ons',
    columns: ['price'],
    join: 'JOIN menu_item_add_on_groups g ON g.id = t.group_id JOIN menu_items m ON m.id = g.menu_item_id JOIN restaurants r ON r.id = m.restaurant_id'
  },
  {
    table: 'sales_orders',
    columns: [
      'item_subtotal',
      'item_total_discount',
      'item_total_tax',
      'sub_total',
      'total_discount',
      'total_tax',
      'total'
    ],
    join: 'JOIN restaurants r ON r.id = t.restaurant_id'
  },
  {
    table: 'sales_order_items',
    columns: ['unit_price', 'subtotal', 'total_discount', 'total_tax', 'total'],
    join: 'JOIN sales_orders o ON o.id = t.sales_order_id JOIN restaurants r ON r.id = o.restaurant_id'
  },
  {
    table: 'sales_order_item_add_ons',
    columns: ['unit_price'],
    join: 'JOIN sales_order_items i ON i.id = t.sales_order_item_id JOIN sales_orders o ON o.id = i.sales_order_id JOIN restaurants r ON r.id = o.restaurant_id'
  },
  {
    table: 'sales_order_item_tax_rates',
    columns: ['taxable', 'amount'],
    join: 'JOIN sales_order_items i ON i.id = t.sales_order_item_id JOIN sales_orders o ON o.id = i.sales_order_id JOIN restaurants r ON r.id = o.restaurant_id'
  },
  {
    table: 'invoices',
    columns: [
      'item_subtotal',
      'item_total_discount',
      'item_total_tax',
      'sub_total',
      'total_discount',
      'total_tax',
      'total',
      'amount_paid',
      'amount_refunded'
    ],
    join: 'JOIN restaurants r ON r.id = t.restaurant_id'
  },
  {
    table: 'invoice_items',
    columns: ['unit_price', 'subtotal', 'total_discount', 'total_tax', 'total'],
    join: 'JOIN invoices v ON v.id = t.invoice_id JOIN restaurants r ON r.id = v.restaurant_id'
  },
  {
    table: 'invoice_item_add_ons',
    columns: ['unit_price'],
    join: 'JOIN invoice_items i ON i.id = t.invoice_item_id JOIN invoices v ON v.id = i.invoice_id JOIN restaurants r ON r.id = v.restaurant_id'
  },
  {
    table: 'invoice_item_tax_rates',
    columns: ['taxable', 'amount'],
    join: 'JOIN invoice_items i ON i.id = t.invoice_item_id JOIN invoices v ON v.id = i.invoice_id JOIN restaurants r ON r.id = v.restaurant_id'
  },
  {
    table: 'invoice_tax_summary',
    columns: ['taxable', 'amount'],
    join: 'JOIN invoices v ON v.id = t.invoice_id JOIN restaurants r ON r.id = v.restaurant_id'
  },
  {
    table: 'payments',
    columns: ['amount', 'refunded_amount'],
    join: 'JOIN restaurants r ON r.id = t.restaurant_id'
  },
  {
    table: 'payment_refunds',
    columns: ['amount'],
    join: 'JOIN payments p ON p.id = t.payment_id JOIN restaurants r ON r.id = p.restaurant_id'
  }
]

/** Rows whose money columns carry more decimals than the restaurant currency allows. */
async function overPreciseRows(restaurantId: string) {
  const offenders: string[] = []
  for (const spec of MONEY_TABLES) {
    const select = spec.columns.map(c => `t.${c}::text AS "${c}"`).join(', ')
    const rows = toRows<Record<string, string | null>>(
      await db.execute(
        sql.raw(
          `SELECT r.currency_code AS currency, ${select} FROM ${spec.table} t ${spec.join} WHERE r.id = '${restaurantId}'`
        )
      )
    )
    for (const row of rows) {
      const digits = currencyDigits(row.currency!)
      for (const column of spec.columns) {
        const value = row[column]
        if (
          value !== null &&
          value !== undefined &&
          !isAtScale(value, digits)
        ) {
          offenders.push(`${spec.table}.${column}=${value} (${row.currency})`)
        }
      }
    }
  }
  return offenders
}

describe('money columns', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('every numeric money column has a scale of at most 4', async () => {
    const rows = toRows<{
      table_name: string
      column_name: string
      numeric_scale: number | string
    }>(
      await db.execute(
        sql`SELECT table_name, column_name, numeric_scale FROM information_schema.columns WHERE table_schema = 'public' AND data_type = 'numeric'`
      )
    )
    expect(rows.length).toBeGreaterThan(20)
    const tooWide = rows.filter(r => Number(r.numeric_scale) > 4)
    expect(tooWide).toEqual([])
    const tracked = new Set(MONEY_TABLES.map(t => t.table))
    for (const spec of MONEY_TABLES) {
      for (const column of spec.columns) {
        expect(
          rows.some(
            r => r.table_name === spec.table && r.column_name === column
          )
        ).toBe(true)
      }
    }
    expect(tracked.size).toBe(MONEY_TABLES.length)
  })

  test('a full flow in KWD and JPY leaves every stored amount at the currency scale', async () => {
    for (const setup of [
      {
        restaurant: {
          country: 'KW',
          currencyCode: 'KWD',
          postalCode: '13001',
          gstin: null,
          pan: null
        },
        price: '1.250',
        addOn: '0.125',
        rate: 5,
        pay: '1.000',
        refund: '0.001'
      },
      {
        restaurant: {
          country: 'JP',
          currencyCode: 'JPY',
          postalCode: '100-0001',
          gstin: null,
          pan: null,
          taxRounding: 'invoice' as const,
          roundingMode: 'down' as const
        },
        price: '1234',
        addOn: '50',
        rate: 10,
        pay: '1000',
        refund: '1'
      }
    ]) {
      const ws = await fx.workspace({
        plan: 'pro',
        restaurant: setup.restaurant
      })
      const ops = await fx.ops(ws.restaurant, { menuPrice: setup.price })
      const [group] = await fx.addOnGroups(ops.menuItem.id, [
        { name: 'Extras', options: [{ name: 'Extra', price: setup.addOn }] }
      ])
      const taxClass = await asUser(ws.owner, () =>
        upsertTaxClassAction({
          restaurantId: ws.restaurant.id,
          name: 'Tax',
          isDefault: true,
          includedInPrice: false,
          rates: [{ name: 'Tax', rate: setup.rate }]
        })
      )
      expectData(taxClass)
      await db
        .update(menuItemsTable)
        .set({ isTaxable: true, taxClassId: taxClass.data.id })
        .where(eq(menuItemsTable.id, ops.menuItem.id))

      const order = await asUser(ws.staff, () =>
        createSessionOrderAction({
          restaurantId: ws.restaurant.id,
          sessionId: ops.session.id,
          items: [
            {
              menuItemId: ops.menuItem.id,
              quantity: 3,
              addOnIds: [group!.options[0]!.id]
            }
          ]
        })
      )
      expectData(order)
      await db
        .update(salesOrdersTable)
        .set({ status: 'completed' })
        .where(eq(salesOrdersTable.id, order.data.id))
      const inv = await asUser(ws.staff, () =>
        createInvoiceFromOrdersAction({
          restaurantId: ws.restaurant.id,
          salesOrderIds: [order.data.id],
          customer: { customerName: 'Guest' }
        })
      )
      expectData(inv)
      const paid = await asUser(ws.staff, () =>
        recordPaymentAction({
          restaurantId: ws.restaurant.id,
          invoiceId: inv.data.id,
          method: 'cash',
          amount: setup.pay
        })
      )
      expectData(paid)
      expectData(
        await asUser(ws.owner, () =>
          refundPaymentAction({
            restaurantId: ws.restaurant.id,
            paymentId: paid.data.payment.id,
            method: 'cash',
            amount: setup.refund,
            reason: 'test'
          })
        )
      )

      expect(await overPreciseRows(ws.restaurant.id)).toEqual([])
    }
  })

  test('the scan itself detects a bad row', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: {
        country: 'US',
        currencyCode: 'USD',
        postalCode: '10001',
        gstin: null,
        pan: null
      }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '9.99' })
    await db
      .update(menuItemsTable)
      .set({ price: '9.995' })
      .where(eq(menuItemsTable.id, ops.menuItem.id))
    const offenders = await overPreciseRows(ws.restaurant.id)
    expect(offenders).toEqual(['menu_items.price=9.9950 (USD)'])
  })
})
