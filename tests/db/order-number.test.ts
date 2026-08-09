import { afterEach, describe, expect, test } from 'bun:test'
import { eq, sql } from 'drizzle-orm'
import { db } from '~/db'
import { restaurantsTable, salesOrdersTable } from '~/db/schema'
import { Fixtures } from '../helpers'

/** postgres-js returns a row array; PGlite returns `{ rows }`. */
const toRows = <T>(result: unknown): T[] =>
  Array.isArray(result)
    ? (result as T[])
    : ((result as { rows: T[] }).rows ?? [])

/**
 * `p_at` exists so the year source can be pinned. Production never passes it,
 * the trigger calls the function with the restaurant id alone.
 */
const nextOrderNumber = async (restaurantId: string, at?: string) => {
  const rows = toRows<{ number: string }>(
    await db.execute(
      at
        ? sql`SELECT get_next_sales_order_number(${restaurantId}, ${at}::timestamptz) AS number`
        : sql`SELECT get_next_sales_order_number(${restaurantId}) AS number`
    )
  )
  return rows[0]?.number
}

// 10:00 on 1 January 2027 in Kiritimati, still 20:00 on 31 December 2026 in
// UTC. The two calendars disagree about the year, which is the whole point.
const NEW_YEAR_EVE = '2026-12-31T20:00:00.000Z'

describe('sales order numbering', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('the year comes from the restaurant, not the server', async () => {
    const ahead = await fx.workspace({
      restaurant: { timezone: 'Pacific/Kiritimati' }
    })
    const behind = await fx.workspace({ restaurant: { timezone: 'UTC' } })

    expect(await nextOrderNumber(ahead.restaurant.id, NEW_YEAR_EVE)).toBe(
      'ORD-2027-000001'
    )
    expect(await nextOrderNumber(behind.restaurant.id, NEW_YEAR_EVE)).toBe(
      'ORD-2026-000001'
    )
  })

  test('the local new-year boundary is half-open to the millisecond', async () => {
    const ws = await fx.workspace({
      restaurant: { timezone: 'Asia/Kolkata' }
    })

    expect(
      await nextOrderNumber(ws.restaurant.id, '2026-12-31T18:29:59.999Z')
    ).toBe('ORD-2026-000001')
    expect(
      await nextOrderNumber(ws.restaurant.id, '2026-12-31T18:30:00.000Z')
    ).toBe('ORD-2027-000001')
  })

  test('the counter is scoped per restaurant and per local year', async () => {
    const ws = await fx.workspace({
      restaurant: { timezone: 'Pacific/Kiritimati' }
    })
    const other = await fx.workspace({
      restaurant: { timezone: 'Pacific/Kiritimati' }
    })

    expect(await nextOrderNumber(ws.restaurant.id, NEW_YEAR_EVE)).toBe(
      'ORD-2027-000001'
    )
    expect(await nextOrderNumber(ws.restaurant.id, NEW_YEAR_EVE)).toBe(
      'ORD-2027-000002'
    )

    // A different restaurant starts its own sequence.
    expect(await nextOrderNumber(other.restaurant.id, NEW_YEAR_EVE)).toBe(
      'ORD-2027-000001'
    )

    // An hour earlier is still 2026 locally, which is a separate counter.
    expect(
      await nextOrderNumber(ws.restaurant.id, '2026-12-31T09:00:00.000Z')
    ).toBe('ORD-2026-000001')
  })

  test('an unusable stored timezone falls back to UTC instead of blocking the order', async () => {
    const ws = await fx.workspace({
      restaurant: { timezone: 'Pacific/Kiritimati' }
    })
    await db
      .update(restaurantsTable)
      .set({ timezone: 'Not/AZone' })
      .where(eq(restaurantsTable.id, ws.restaurant.id))

    expect(await nextOrderNumber(ws.restaurant.id, NEW_YEAR_EVE)).toBe(
      'ORD-2026-000001'
    )
  })

  test('the insert trigger still numbers orders without being asked', async () => {
    const ws = await fx.workspace({ restaurant: { timezone: 'Asia/Kolkata' } })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '100.00' })

    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: {
        id: ops.menuItem.id,
        name: ops.menuItem.name,
        price: '100.00'
      }
    })

    const [row] = await db
      .select({ orderNumber: salesOrdersTable.orderNumber })
      .from(salesOrdersTable)
      .where(eq(salesOrdersTable.id, order.id))

    expect(row?.orderNumber).toMatch(/^ORD-\d{4}-\d{6}$/)

    // The trigger takes the year from the restaurant's clock too.
    const localYear = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric'
    }).format(new Date())
    expect(row?.orderNumber).toContain(`ORD-${localYear}-`)
  })
})
