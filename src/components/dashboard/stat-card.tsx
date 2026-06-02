import { TrendingDownIcon, TrendingUpIcon } from 'lucide-react'
import type { ComponentType } from 'react'
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '~/components/ui/card'
import { Skeleton } from '~/components/ui/skeleton'
import { cn } from '~/lib/cn'

type StatCardProps = {
  label: string
  value: string | number
  /** Period-over-period change as a percentage. null hides the trend. */
  delta?: number | null
  hint?: string
  icon?: ComponentType<{ className?: string }>
  loading?: boolean
}

/** Compact KPI card: label, big value, optional trend delta and hint. */
export function StatCard({
  label,
  value,
  delta,
  hint,
  icon: Icon,
  loading
}: StatCardProps) {
  const showDelta = typeof delta === 'number'
  const up = (delta ?? 0) >= 0

  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        {Icon ? (
          <CardAction>
            <Icon className="text-muted-foreground size-4" />
          </CardAction>
        ) : null}
        <CardTitle className="text-2xl tabular-nums">
          {loading ? <Skeleton className="h-8 w-24" /> : value}
        </CardTitle>
      </CardHeader>
      {(showDelta || hint) && !loading ? (
        <CardContent className="flex items-center gap-2">
          {showDelta ? (
            <span
              className={cn(
                'inline-flex items-center gap-0.5 text-xs font-medium',
                up ? 'text-success' : 'text-destructive'
              )}
            >
              {up ? (
                <TrendingUpIcon className="size-3" />
              ) : (
                <TrendingDownIcon className="size-3" />
              )}
              {Math.abs(delta ?? 0).toFixed(1)}%
            </span>
          ) : null}
          {hint ? (
            <span className="text-muted-foreground text-xs">{hint}</span>
          ) : null}
        </CardContent>
      ) : null}
    </Card>
  )
}
