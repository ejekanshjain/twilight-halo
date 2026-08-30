import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { getReportAction } from '~/app/(app)/actions/report'
import { db } from '~/db'
import {
  salesOrderItemsTable,
  salesOrderItemTaxRatesTable,
  salesOrdersTable
} from '~/db/schema'
import { asUser, expectData, Fixtures } from '../helpers'

const gstReport = (restaurantId: string, from: Date, to: Date) =>
  getReportAction({ slug: 'gst', restaurantId, from, to })

describe('gst report', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  const range = {
    from: new Date('2026-01-01T00:00:00.000Z'),
    to: new Date('2026-02-01T00:00:00.000Z')
  }

  test('aggregates taxable sales, tax charged, and per-rate breakdown', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })

    // Completed order, item subtotal 100, tax 18 (one rate line: GST 18%).
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      total: '118.00',
      status: 'completed'
    })
    await db
      .update(salesOrdersTable)
      .set({
        itemSubtotal: '100.00',
        subTotal: '100.00',
        totalTax: '18.00',
        total: '118.00',
        createdAt: new Date('2026-01-10T00:00:00.000Z')
      })
      .where(eq(salesOrdersTable.id, order.id))
    // Attach a tax-rate line to the seeded order item.
    const [item] = await db.query.salesOrderItemsTable.findMany({
      where: eq(salesOrderItemsTable.salesOrderId, order.id),
      columns: { id: true }
    })
    if (!item) throw new Error('Expected order item')
    // The fixture puts `total` into the item subtotal too; align it with the
    // order-level item_subtotal of 100 so taxable sales reads 100.
    await db
      .update(salesOrderItemsTable)
      .set({ subtotal: '100.00', totalTax: '18.00', total: '118.00' })
      .where(eq(salesOrderItemsTable.id, item.id))
    await db.insert(salesOrderItemTaxRatesTable).values({
      salesOrderItemId: item.id,
      sortOrder: 0,
      name: 'GST',
      rate: '18.0000',
      exemptionType: 'none',
      exemptionValue: '0'
    })

    const report = await asUser(ws.owner, () =>
      gstReport(ws.restaurant.id, range.from, range.to)
    )
    expectData(report)
    const k = (label: string) =>
      report.data.kpis.find(k => k.label === label)?.value
    expect(k('Taxable sales')).toBe('₹100.00')
    expect(k('Tax charged')).toBe('₹18.00')

    const taxChart = report.data.charts.find(c => c.title === 'Tax by rate')
    expect(taxChart?.type).toBe('bars')
    const bars = taxChart?.data as { label: string; value: number }[]
    expect(bars[0]?.label).toContain('18%')
    expect(bars[0]?.value).toBeCloseTo(18, 2)

    const taxTable = report.data.tables.find(t => t.title === 'Tax by rate')
    expect(taxTable?.rows[0]?.[0]).toBe('18%')
    expect(taxTable?.rows[0]?.[1]).toBe('GST')
  })

  test('staff cannot see gst financials', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const staff = await asUser(ws.staff, () =>
      gstReport(ws.restaurant.id, range.from, range.to)
    )
    expectData(staff)
    expect(staff.data.canSeeFinancials).toBe(false)
    expect(staff.data.kpis).toEqual([])
  })
})
