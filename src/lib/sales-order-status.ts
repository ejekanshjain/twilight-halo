/**
 * Sales order status values.
 *
 * Client-safe: no DB/drizzle imports. Keep in sync with
 * `salesOrderStatusEnum` in `~/db/enums`.
 */

export const SALES_ORDER_STATUSES = [
  'pending',
  'preparing',
  'ready',
  'completed',
  'cancelled'
] as const

export type SalesOrderStatus = (typeof SALES_ORDER_STATUSES)[number]
