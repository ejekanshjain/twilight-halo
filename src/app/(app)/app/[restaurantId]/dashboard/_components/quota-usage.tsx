'use client'

import { getRestaurantQuotaUsage } from '~/app/(app)/actions/dashboard'
import { ChartCard } from '~/components/dashboard/chart-card'
import { formatNumber } from '~/components/dashboard/format'
import { Badge } from '~/components/ui/badge'
import { Skeleton } from '~/components/ui/skeleton'
import { cn } from '~/lib/cn'
import {
  formatStorageSize,
  PLAN_USAGE_HINTS,
  PLAN_USAGE_KEYS,
  PLAN_USAGE_LABELS,
  PLAN_USAGE_WARNING_RATIO,
  planUsageRatio,
  type PlanUsageMetric
} from '~/lib/plan-usage'
import { useSafeActionQuery } from '~/lib/safe-action-client'

function formatAmount(value: number, unit: PlanUsageMetric['unit']): string {
  return unit === 'bytes' ? formatStorageSize(value) : formatNumber(value)
}

/** What the figure reads as: `12 of 50`, `12 of unlimited`, or `not included`. */
function usageText(metric: PlanUsageMetric): string {
  const used = formatAmount(metric.used, metric.unit)
  if (metric.limit < 0) return `${used} of unlimited`
  if (metric.limit === 0) return `${used} used, not included in your plan`
  return `${used} of ${formatAmount(metric.limit, metric.unit)}`
}

function QuotaMeter({ metric }: { metric: PlanUsageMetric }) {
  const ratio = planUsageRatio(metric)
  const full = ratio >= 1
  const warning = !full && ratio >= PLAN_USAGE_WARNING_RATIO
  const unlimited = metric.limit < 0

  return (
    <div className="border-border rounded-lg border p-4">
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-medium">{PLAN_USAGE_LABELS[metric.key]}</p>
        {full ? (
          <Badge variant="destructive">Full</Badge>
        ) : warning ? (
          <Badge variant="secondary">{Math.round(ratio * 100)}%</Badge>
        ) : null}
      </div>

      <p className="mt-1 text-lg font-semibold tabular-nums">
        {formatAmount(metric.used, metric.unit)}
      </p>

      <div
        className="bg-muted mt-3 h-1.5 overflow-hidden rounded-full"
        role="progressbar"
        aria-label={PLAN_USAGE_LABELS[metric.key]}
        aria-valuenow={Math.round(ratio * 100)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuetext={usageText(metric)}
      >
        <div
          className={cn(
            'h-full rounded-full transition-[width]',
            full
              ? 'bg-destructive'
              : warning
                ? 'bg-warning'
                : unlimited
                  ? 'bg-muted-foreground/40'
                  : 'bg-primary'
          )}
          style={{ width: unlimited ? '100%' : `${Math.max(ratio * 100, 2)}%` }}
        />
      </div>

      <p className="text-muted-foreground mt-2 text-xs">{usageText(metric)}</p>
      <p className="text-muted-foreground mt-0.5 text-xs">
        {PLAN_USAGE_HINTS[metric.key]}
      </p>
    </div>
  )
}

/**
 * Plan quota usage, for owners and admins.
 *
 * Renders last on the dashboard: it describes the restaurant's standing against
 * its plan, not the trading period above it.
 */
export function QuotaUsage({ restaurantId }: { restaurantId: string }) {
  const { data, isLoading, isError } = useSafeActionQuery(
    `restaurant-quota-usage-${restaurantId}`,
    getRestaurantQuotaUsage,
    { restaurantId },
    { staleTime: 60_000 }
  )

  if (isError) return null

  const metrics = data?.metrics ?? []
  const noPlan = !isLoading && !data

  return (
    <ChartCard
      title="Plan Usage"
      description="What this restaurant has used against its plan limits"
      action={
        data ? <Badge variant="secondary">{data.planName}</Badge> : undefined
      }
    >
      {noPlan ? (
        <p className="text-muted-foreground py-2 text-sm">
          This restaurant has no active plan. Contact support to have one
          assigned.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading
            ? PLAN_USAGE_KEYS.map(key => (
                <Skeleton key={key} className="h-32 rounded-lg" />
              ))
            : metrics.map(metric => (
                <QuotaMeter key={metric.key} metric={metric} />
              ))}
        </div>
      )}
    </ChartCard>
  )
}
