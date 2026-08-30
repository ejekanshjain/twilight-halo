import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { getReportAction } from '~/app/(app)/actions/report'
import { db } from '~/db'
import { salesOrdersTable } from '~/db/schema'
import { MAX_DASHBOARD_RANGE_MS } from '~/lib/dashboard-metrics'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  expectValidationError,
  Fixtures
} from '../helpers'

const salesSummary = (restaurantId: string, from: Date, to: Date) =>
  getReportAction({ slug: 'sales-summary', restaurantId, from, to })

describe('sales summary report', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  const range = {
    from: new Date('2026-01-01T00:00:00.000Z'),
    to: new Date('2026-02-01T00:00:00.000Z')
  }

  const seedOrderAt = async (
    restaurant: Awaited<ReturnType<Fixtures['workspace']>>['restaurant'],
    menuItem: { id: string; name: string; price: string },
    createdAt: Date,
    status: 'completed' | 'cancelled' = 'completed'
  ) => {
    const order = await fx.seedOrder(restaurant, {
      menuItem,
      total: menuItem.price,
      status
    })
    await db
      .update(salesOrdersTable)
      .set({ createdAt })
      .where(eq(salesOrdersTable.id, order.id))
  }

  test('staff cannot see financials; owner sees rollups', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    const menuItem = {
      id: ops.menuItem.id,
      name: ops.menuItem.name,
      price: '100.00'
    }
    await seedOrderAt(ws.restaurant, menuItem, range.from)
    await seedOrderAt(ws.restaurant, menuItem, range.from)

    const staff = await asUser(ws.staff, () =>
      salesSummary(ws.restaurant.id, range.from, range.to)
    )
    expectData(staff)
    expect(staff.data.canSeeFinancials).toBe(false)
    expect(staff.data.kpis).toEqual([])
    expect(staff.data.csv.rows).toEqual([])

    const owner = await asUser(ws.owner, () =>
      salesSummary(ws.restaurant.id, range.from, range.to)
    )
    expectData(owner)
    expect(owner.data.canSeeFinancials).toBe(true)
    const kpis = owner.data.kpis
    const gross = kpis.find(k => k.label === 'Gross sales')
    const net = kpis.find(k => k.label === 'Net sales')
    const completedRevenue = kpis.find(k => k.label === 'Completed revenue')
    const completedOrders = kpis.find(k => k.label === 'Completed orders')
    expect(gross?.value).toBe('₹200.00')
    expect(net?.value).toBe('₹200.00')
    expect(completedRevenue?.value).toBe('₹200.00')
    expect(completedOrders?.value).toBe('2')
  })

  test('rollups read the order snapshot money columns', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      },
      total: '90.00',
      status: 'completed'
    })
    const [seeded] = await db
      .select({ id: salesOrdersTable.id })
      .from(salesOrdersTable)
      .where(eq(salesOrdersTable.restaurantId, ws.restaurant.id))
    if (!seeded) throw new Error('Expected seeded order')
    await db
      .update(salesOrdersTable)
      .set({
        itemSubtotal: '100.00',
        subTotal: '100.00',
        totalDiscount: '10.00',
        totalTax: '18.00',
        total: '90.00',
        createdAt: new Date('2026-01-10T00:00:00.000Z')
      })
      .where(eq(salesOrdersTable.id, seeded.id))

    const report = await asUser(ws.owner, () =>
      salesSummary(ws.restaurant.id, range.from, range.to)
    )
    expectData(report)
    const k = (label: string) =>
      report.data.kpis.find(k => k.label === label)?.value ?? undefined
    expect(k('Gross sales')).toBe('₹100.00')
    expect(k('Discounts')).toBe('₹10.00')
    expect(k('Tax collected')).toBe('₹18.00')
    expect(k('Net sales')).toBe('₹90.00')
  })

  test('cancelled orders count toward gross/rows but not completed revenue', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '50.00' })
    const menuItem = {
      id: ops.menuItem.id,
      name: ops.menuItem.name,
      price: '50.00'
    }
    await seedOrderAt(ws.restaurant, menuItem, range.from, 'cancelled')

    const report = await asUser(ws.owner, () =>
      salesSummary(ws.restaurant.id, range.from, range.to)
    )
    expectData(report)
    const k = (label: string) =>
      report.data.kpis.find(k => k.label === label)?.value
    expect(k('Gross sales')).toBe('₹50.00')
    expect(k('Cancelled revenue')).toBe('₹50.00')
    expect(k('Completed revenue')).toBe('₹0.00')
    expect(k('Completed orders')).toBe('0')
    expect(report.data.csv.rows).toHaveLength(1)
    expect(report.data.csv.rows[0]?.[1]).toBe('cancelled')
  })

  test('trend series buckets on the restaurant local day and is zero-filled', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { timezone: 'Asia/Kolkata' }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })
    await seedOrderAt(
      ws.restaurant,
      { id: ops.menuItem.id, name: ops.menuItem.name, price: '100.00' },
      new Date('2026-01-10T20:00:00.000Z')
    )

    const report = await asUser(ws.owner, () =>
      salesSummary(
        ws.restaurant.id,
        new Date('2026-01-05T00:00:00.000Z'),
        new Date('2026-01-20T00:00:00.000Z')
      )
    )
    expectData(report)
    const netChart = report.data.charts.find(
      c => c.title === 'Net sales over time'
    )
    expect(netChart?.type).toBe('area')
    const points = netChart?.data as { date: string; value: number }[]
    expect(points.find(p => p.date === '2026-01-11')?.value).toBe(100)
    expect(points.find(p => p.date === '2026-01-10')?.value).toBe(0)
    expect(points.reduce((s, p) => s + p.value, 0)).toBe(100)
  })

  test('CSV rows are order-level, newest first', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '40.00' })
    const menuItem = {
      id: ops.menuItem.id,
      name: ops.menuItem.name,
      price: '40.00'
    }
    await seedOrderAt(
      ws.restaurant,
      menuItem,
      new Date('2026-01-05T00:00:00.000Z')
    )
    await seedOrderAt(
      ws.restaurant,
      menuItem,
      new Date('2026-01-06T00:00:00.000Z')
    )

    const report = await asUser(ws.owner, () =>
      salesSummary(ws.restaurant.id, range.from, range.to)
    )
    expectData(report)
    expect(report.data.csv.rows).toHaveLength(2)
    expect(report.data.csv.headers).toContain('Order #')
    const first = report.data.csv.rows[0]
    expect(first?.[0]).toBeTruthy() // order number
    expect(first?.[6]).toBe(40) // subtotal
    expect(first?.[9]).toBe(40) // total
  })

  test('outsider cannot load the report; anonymous gets Unauthorized', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(other.owner, () =>
        salesSummary(ws.restaurant.id, range.from, range.to)
      )
    )
    expectServerError(
      await asAnonymous(() =>
        salesSummary(ws.restaurant.id, range.from, range.to)
      ),
      'Unauthorized'
    )
  })

  test('rejects inverted and unbounded date ranges', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        salesSummary(
          ws.restaurant.id,
          new Date('2026-02-01T00:00:00.000Z'),
          new Date('2026-01-01T00:00:00.000Z')
        )
      )
    )
    expectValidationError(
      await asUser(ws.owner, () =>
        salesSummary(
          ws.restaurant.id,
          range.from,
          new Date(range.from.getTime() + MAX_DASHBOARD_RANGE_MS + 1)
        )
      )
    )
  })

  test('unknown slug is rejected by validation', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    expectValidationError(
      await asUser(ws.owner, () =>
        getReportAction({
          slug: 'nope' as 'sales-summary',
          restaurantId: ws.restaurant.id,
          ...range
        })
      )
    )
  })
})
