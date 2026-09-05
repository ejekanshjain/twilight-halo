/**
 * Sales order source values: where the order was placed.
 *
 * Client-safe: no DB/drizzle imports. Keep in sync with
 * `salesOrderSourceEnum` in `~/db/enums`.
 */

export const SALES_ORDER_SOURCES = ['qr', 'staff'] as const

export type SalesOrderSource = (typeof SALES_ORDER_SOURCES)[number]

export const SALES_ORDER_SOURCE_LABELS: Record<SalesOrderSource, string> = {
  qr: 'QR Menu',
  staff: 'Staff'
}

export function salesOrderSourceLabel(source: string): string {
  return SALES_ORDER_SOURCE_LABELS[source as SalesOrderSource] ?? source
}
