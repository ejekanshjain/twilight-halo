'use client'

import { CalendarClock, Sparkles } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle
} from '~/components/ui/card'
import { formatDate } from '~/lib/format-date'

type Subscription = {
  status: string
  cancelAtPeriodEnd: boolean
  currentPeriodEnd: Date
  trialEndsAt: Date | null
  plan: { name: string; description: string | null } | null
  price: { displayAmount: string; currencyCode: string; cycle: string } | null
} | null

const STATUS_LABEL: Record<string, string> = {
  trialing: 'Trial',
  active: 'Active',
  past_due: 'Past due',
  canceled: 'Canceled',
  incomplete: 'Incomplete',
  unpaid: 'Unpaid'
}

const STATUS_VARIANT: Record<string, string> = {
  trialing: 'bg-primary/15 text-primary',
  active: 'bg-success/15 text-success',
  past_due: 'bg-warning/15 text-warning',
  incomplete: 'bg-warning/15 text-warning',
  canceled: 'bg-destructive/15 text-destructive',
  unpaid: 'bg-destructive/15 text-destructive'
}

export function CurrentSubscriptionCard({
  subscription,
  onCancel,
  onResume,
  cancelPending,
  resumePending
}: {
  subscription: Subscription
  onCancel: () => void
  onResume: () => void
  cancelPending: boolean
  resumePending: boolean
}) {
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    setNow(Date.now())
  }, [])

  if (!subscription) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No active subscription</CardTitle>
          <CardDescription>
            Choose a plan below to start your subscription.
          </CardDescription>
        </CardHeader>
      </Card>
    )
  }

  const isTrial = subscription.status === 'trialing'
  const periodEnd = new Date(subscription.currentPeriodEnd)
  const trialEnd = subscription.trialEndsAt
    ? new Date(subscription.trialEndsAt)
    : null

  const trialDaysLeft =
    trialEnd && now !== null
      ? Math.max(
          0,
          Math.ceil((trialEnd.getTime() - now) / (1000 * 60 * 60 * 24))
        )
      : null

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              {subscription.plan?.name ?? 'Subscription'}
              <Badge
                className={STATUS_VARIANT[subscription.status] ?? 'bg-muted'}
              >
                {STATUS_LABEL[subscription.status] ?? subscription.status}
              </Badge>
              {subscription.cancelAtPeriodEnd ? (
                <Badge className="bg-warning/15 text-warning">
                  Cancels at period end
                </Badge>
              ) : null}
            </CardTitle>
            {subscription.plan?.description ? (
              <CardDescription>{subscription.plan.description}</CardDescription>
            ) : null}
          </div>
          {subscription.price ? (
            <div className="text-right">
              <div className="text-foreground text-lg font-semibold">
                {subscription.price.currencyCode}{' '}
                {subscription.price.displayAmount}
              </div>
              <div className="text-muted-foreground text-sm">
                per {subscription.price.cycle === 'annual' ? 'year' : 'month'}
              </div>
            </div>
          ) : null}
        </div>
      </CardHeader>
      <CardContent className="flex flex-wrap items-center justify-between gap-4">
        <div className="text-muted-foreground flex flex-col gap-1 text-sm">
          {isTrial && trialEnd ? (
            <span className="text-foreground inline-flex items-center gap-2">
              <Sparkles className="h-4 w-4" />
              Trial ends in {trialDaysLeft} day{trialDaysLeft === 1 ? '' : 's'}{' '}
              ({formatDate(trialEnd)})
            </span>
          ) : null}
          <span className="inline-flex items-center gap-2">
            <CalendarClock className="h-4 w-4" />
            {subscription.cancelAtPeriodEnd ? 'Access ends' : 'Renews on'}{' '}
            {formatDate(periodEnd)}
          </span>
        </div>
        <div className="flex gap-2">
          {!isTrial && !subscription.cancelAtPeriodEnd ? (
            <Button
              variant="outline"
              onClick={onCancel}
              disabled={cancelPending}
            >
              {cancelPending ? 'Cancelling...' : 'Cancel subscription'}
            </Button>
          ) : null}
          {subscription.cancelAtPeriodEnd ? (
            <Button onClick={onResume} disabled={resumePending}>
              {resumePending ? 'Resuming...' : 'Resume subscription'}
            </Button>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}
