'use client'

import { AlertTriangle, Loader2, RefreshCw } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { Card, CardContent } from '~/components/ui/card'
import { cn } from '~/lib/cn'

type DashboardLoadErrorProps = {
  /** Full-page replacement when no metrics loaded. Inline banner when last data is still shown. */
  variant: 'page' | 'banner'
  onRetry: () => void
  isRetrying?: boolean
  className?: string
}

/**
 * Error UI for dashboard metric queries. Never invent zeros on failure:
 * page variant replaces the body; banner keeps last good numbers above it.
 */
export function DashboardLoadError({
  variant,
  onRetry,
  isRetrying = false,
  className
}: DashboardLoadErrorProps) {
  if (variant === 'banner') {
    return (
      <div
        role="alert"
        className={cn(
          'border-destructive/30 bg-destructive/5 text-destructive flex flex-col gap-3 rounded-lg border px-4 py-3 sm:flex-row sm:items-center sm:justify-between',
          className
        )}
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
          <div className="space-y-0.5">
            <p className="text-sm font-medium">
              Couldn’t refresh dashboard data
            </p>
            <p className="text-destructive/80 text-xs">
              Showing the last numbers that loaded. Retry to load the current
              range.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0 self-start sm:self-auto"
          disabled={isRetrying}
          onClick={onRetry}
        >
          {isRetrying ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <RefreshCw className="size-3.5" />
          )}
          Retry
        </Button>
      </div>
    )
  }

  return (
    <Card className={cn('border-destructive/20', className)} role="alert">
      <CardContent className="flex flex-col items-center justify-center px-6 py-16 text-center">
        <AlertTriangle
          className="text-muted-foreground/50 size-12"
          aria-hidden
        />
        <h2 className="mt-4 text-lg font-semibold tracking-tight">
          Dashboard Data Didn’t Load
        </h2>
        <p className="text-muted-foreground mt-2 max-w-md text-sm">
          Metrics for this range couldn’t be loaded. Check your connection and
          try again. A failed load is not the same as a quiet day.
        </p>
        <Button
          type="button"
          className="mt-6"
          disabled={isRetrying}
          onClick={onRetry}
        >
          {isRetrying ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <RefreshCw className="size-4" />
          )}
          Try again
        </Button>
      </CardContent>
    </Card>
  )
}
