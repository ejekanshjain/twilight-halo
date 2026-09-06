/**
 * Plan quota vocabulary: what the limits are called and how they read.
 *
 * Client-safe by design: no database, no secrets. The dashboard panel and the
 * server-side counters in `~/lib/plan-limits` share these keys and labels, so a
 * quota the platform enforces and a quota the owner sees can never drift apart.
 */

export const PLAN_USAGE_KEYS = [
  'orders',
  'tables',
  'menuItems',
  'menuCategories',
  'staff',
  'storage'
] as const

export type PlanUsageKey = (typeof PLAN_USAGE_KEYS)[number]

/** `-1` is the unlimited sentinel every quota assertion reads. */
export const UNLIMITED = -1

export type PlanUsageMetric = {
  key: PlanUsageKey
  used: number
  /** In the metric's own unit, or `UNLIMITED`. */
  limit: number
  /** Counts render as plain numbers; bytes render as KB, MB, or GB. */
  unit: 'count' | 'bytes'
}

export const PLAN_USAGE_LABELS: Record<PlanUsageKey, string> = {
  orders: 'Orders this month',
  tables: 'Tables',
  menuItems: 'Menu items',
  menuCategories: 'Menu categories',
  staff: 'Staff members',
  storage: 'File storage'
}

/** One line under each figure, naming what the platform counts. */
export const PLAN_USAGE_HINTS: Record<PlanUsageKey, string> = {
  orders: 'Resets on the first of your local month',
  tables: 'Tables you can seat guests at',
  menuItems: 'Draft, active, and archived items',
  menuCategories: 'Grouped sections on your menu',
  staff: 'Admins and staff, excluding you',
  storage: 'Logos and menu photos you uploaded'
}

/** Usage at or above this share of the limit is worth flagging. */
export const PLAN_USAGE_WARNING_RATIO = 0.8

const BYTES_PER_MB = 1024 * 1024

/**
 * The menu category ceiling a plan implies.
 *
 * Categories have no column of their own: a plan allows one for every four menu
 * items it permits. `assertMenuCategoriesQuota` and the usage panel both read
 * it from here.
 */
export function menuCategoryLimit(maxMenuItems: number): number {
  return maxMenuItems < 0 ? UNLIMITED : Math.ceil(maxMenuItems / 4)
}

export function megabytesToBytes(megabytes: number): number {
  return megabytes * BYTES_PER_MB
}

/** Storage size in the largest unit that keeps the figure readable. */
export function formatStorageSize(bytes: number): string {
  if (bytes >= BYTES_PER_MB * 1024) {
    const gb = bytes / (BYTES_PER_MB * 1024)
    return `${Number.isInteger(gb) ? gb : gb.toFixed(1)} GB`
  }
  if (bytes >= BYTES_PER_MB) {
    const mb = bytes / BYTES_PER_MB
    return `${Number.isInteger(mb) ? mb : mb.toFixed(1)} MB`
  }
  return `${Math.ceil(bytes / 1024)} KB`
}

/**
 * Share of the limit a usage figure takes, from 0 to 1.
 *
 * An unlimited quota is always 0. A zero limit means the plan excludes the
 * feature, so any use at all reads as full.
 */
export function planUsageRatio(metric: PlanUsageMetric): number {
  if (metric.limit < 0) return 0
  if (metric.limit === 0) return metric.used > 0 ? 1 : 0
  return Math.min(metric.used / metric.limit, 1)
}
