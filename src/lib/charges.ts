import 'server-only'

import { and, asc, eq, inArray } from 'drizzle-orm'
import type { db, DbTx } from '~/db'
import { restaurantChargesTable } from '~/db/schema'
import { AppError, AppErrorCode } from './errors'
import {
  loadTaxRatesByClass,
  taxTreatmentFor,
  type OrderCharge
} from './orders'
import type { SalesOrderSource } from './sales-order-source'

type ChargeSelection =
  /** The charges an order from this source starts with. */
  | { source: SalesOrderSource }
  /** Exactly these registry charges, as staff picked them. */
  | { chargeIds: readonly string[] }

/**
 * Registry charges for a new order, as the snapshots it will carry.
 *
 * Only active charges of the restaurant are returned, in registry order. An
 * explicit id that is inactive, unknown, or another restaurant's fails the
 * whole selection rather than being dropped, so staff never place an order
 * without a charge they ticked.
 *
 * Takes `db` or a transaction, like `loadTaxRatesByClass`.
 */
export async function loadOrderCharges(
  client: DbTx | typeof db,
  restaurantId: string,
  selection: ChargeSelection
): Promise<OrderCharge[]> {
  const ids =
    'chargeIds' in selection ? [...new Set(selection.chargeIds)] : undefined
  if (ids && !ids.length) return []

  const rows = await client.query.restaurantChargesTable.findMany({
    where: and(
      eq(restaurantChargesTable.restaurantId, restaurantId),
      eq(restaurantChargesTable.isActive, true),
      ids
        ? inArray(restaurantChargesTable.id, ids)
        : 'source' in selection && selection.source === 'qr'
          ? eq(restaurantChargesTable.autoApplyQr, true)
          : eq(restaurantChargesTable.autoApplyStaff, true)
    ),
    columns: {
      id: true,
      name: true,
      type: true,
      value: true,
      apply: true,
      taxClassId: true
    },
    orderBy: [
      asc(restaurantChargesTable.sortOrder),
      asc(restaurantChargesTable.name),
      asc(restaurantChargesTable.id)
    ]
  })

  if (ids && rows.length !== ids.length) {
    throw new AppError(
      AppErrorCode.NOT_FOUND,
      'One or more charges are no longer available. Refresh and pick again.'
    )
  }

  const taxRatesByClass = await loadTaxRatesByClass(
    client,
    rows.flatMap(row => (row.taxClassId ? [row.taxClassId] : []))
  )

  return rows.map(row => {
    const isTaxable = row.taxClassId !== null
    return {
      chargeId: row.id,
      name: row.name,
      type: row.type,
      value: row.value,
      apply: row.apply,
      isTaxable,
      taxClassId: row.taxClassId,
      ...taxTreatmentFor(
        { isTaxable, taxClassId: row.taxClassId },
        taxRatesByClass
      )
    }
  })
}
