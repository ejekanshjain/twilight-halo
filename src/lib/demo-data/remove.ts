import 'server-only'

import { and, eq, inArray } from 'drizzle-orm'
import type { DbTx } from '~/db'
import {
  cartsTable,
  guestSessionsTable,
  invoicesTable,
  restaurantTableSessionsTable,
  salesOrdersTable
} from '~/db/schema'

/** Counts of the rows one delete took out, for the toast the owner sees. */
export type DemoDataRemoval = {
  orders: number
  invoices: number
  sessions: number
  guests: number
}

/**
 * Guest ids removed in one statement. Postgres encodes a statement's bind
 * parameter count as an int16, so a long `IN (…)` list has to be chunked.
 */
const GUEST_DELETE_CHUNK = 1_000

/**
 * Remove everything `generateDemoData` wrote for one restaurant.
 *
 * Deletion order follows the foreign keys: invoices release their payments and
 * refunds, orders release their lines and reviews, and only then can the table
 * sessions go, since an order references its session with `restrict`.
 *
 * Guest records carry no restaurant, so they are matched by the demo sessions,
 * carts, and orders that pointed at them, collected before those rows go.
 */
export async function deleteDemoData(
  tx: DbTx,
  restaurantId: string
): Promise<DemoDataRemoval> {
  const guestIds = new Set<string>()

  const collect = (rows: { guestSessionId: string | null }[]) => {
    for (const row of rows) {
      if (row.guestSessionId) guestIds.add(row.guestSessionId)
    }
  }

  collect(
    await tx
      .select({ guestSessionId: restaurantTableSessionsTable.guestSessionId })
      .from(restaurantTableSessionsTable)
      .where(
        and(
          eq(restaurantTableSessionsTable.restaurantId, restaurantId),
          eq(restaurantTableSessionsTable.isDemo, true)
        )
      )
  )
  collect(
    await tx
      .select({ guestSessionId: cartsTable.guestSessionId })
      .from(cartsTable)
      .where(
        and(
          eq(cartsTable.restaurantId, restaurantId),
          eq(cartsTable.isDemo, true)
        )
      )
  )
  collect(
    await tx
      .select({ guestSessionId: salesOrdersTable.guestSessionId })
      .from(salesOrdersTable)
      .where(
        and(
          eq(salesOrdersTable.restaurantId, restaurantId),
          eq(salesOrdersTable.isDemo, true)
        )
      )
  )

  const invoices = await tx
    .delete(invoicesTable)
    .where(
      and(
        eq(invoicesTable.restaurantId, restaurantId),
        eq(invoicesTable.isDemo, true)
      )
    )
    .returning({ id: invoicesTable.id })

  const orders = await tx
    .delete(salesOrdersTable)
    .where(
      and(
        eq(salesOrdersTable.restaurantId, restaurantId),
        eq(salesOrdersTable.isDemo, true)
      )
    )
    .returning({ id: salesOrdersTable.id })

  await tx
    .delete(cartsTable)
    .where(
      and(
        eq(cartsTable.restaurantId, restaurantId),
        eq(cartsTable.isDemo, true)
      )
    )

  const sessions = await tx
    .delete(restaurantTableSessionsTable)
    .where(
      and(
        eq(restaurantTableSessionsTable.restaurantId, restaurantId),
        eq(restaurantTableSessionsTable.isDemo, true)
      )
    )
    .returning({ id: restaurantTableSessionsTable.id })

  let guests = 0
  const ids = Array.from(guestIds)
  for (let start = 0; start < ids.length; start += GUEST_DELETE_CHUNK) {
    const removed = await tx
      .delete(guestSessionsTable)
      .where(
        and(
          inArray(
            guestSessionsTable.id,
            ids.slice(start, start + GUEST_DELETE_CHUNK)
          ),
          eq(guestSessionsTable.isDemo, true)
        )
      )
      .returning({ id: guestSessionsTable.id })
    guests += removed.length
  }

  return {
    orders: orders.length,
    invoices: invoices.length,
    sessions: sessions.length,
    guests
  }
}
