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

export const SALES_ORDER_STATUS_LABELS: Record<SalesOrderStatus, string> = {
  pending: 'Pending',
  preparing: 'Preparing',
  ready: 'Ready',
  completed: 'Completed',
  cancelled: 'Cancelled'
}

/** Statuses of an order that still needs work before its table can close. */
export const ACTIVE_ORDER_STATUSES: readonly SalesOrderStatus[] = [
  'pending',
  'preparing',
  'ready'
]

/** The status one step ahead. Completed and cancelled orders have none. */
export const NEXT_ORDER_STATUS: Partial<
  Record<SalesOrderStatus, SalesOrderStatus>
> = {
  pending: 'preparing',
  preparing: 'ready',
  ready: 'completed'
}

/** Statuses an undo can step back from. */
export const REVERTIBLE_ORDER_STATUSES = [
  'preparing',
  'ready',
  'completed'
] as const satisfies readonly SalesOrderStatus[]

export type RevertibleOrderStatus = (typeof REVERTIBLE_ORDER_STATUSES)[number]

/** The status an undo returns an order to. */
export const PREVIOUS_ORDER_STATUS: Record<
  RevertibleOrderStatus,
  SalesOrderStatus
> = {
  preparing: 'pending',
  ready: 'preparing',
  completed: 'ready'
}

/** Whether an undo can step an order back from this status. */
export const isRevertibleStatus = (
  status: SalesOrderStatus
): status is RevertibleOrderStatus => status in PREVIOUS_ORDER_STATUS
