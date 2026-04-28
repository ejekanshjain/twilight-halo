'use client'

import { useQueryClient } from '@tanstack/react-query'
import { AlertCircle, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import {
  cancelSubscriptionAction,
  changePlanAction,
  createCheckoutSessionAction,
  getAvailablePlansAction,
  getBillingOverviewAction,
  resumeSubscriptionAction
} from '~/app/(app)/actions/billing'
import { Button } from '~/components/ui/button'
import {
  useSafeActionMutation,
  useSafeActionQuery
} from '~/lib/safe-action-client'
import { CurrentSubscriptionCard } from './current-subscription-card'
import { InvoiceHistoryTable } from './invoice-history-table'
import { PlanGrid } from './plan-grid'

export function BillingContent() {
  const queryClient = useQueryClient()
  const [pendingPriceId, setPendingPriceId] = useState<string | null>(null)

  const overview = useSafeActionQuery(
    'billing-overview',
    getBillingOverviewAction
  )
  const plans = useSafeActionQuery('billing-plans', getAvailablePlansAction)

  const refetchOverview = () =>
    queryClient.invalidateQueries({ queryKey: ['billing-overview'] })

  const checkout = useSafeActionMutation(createCheckoutSessionAction, {
    onSuccess: data => {
      if (data?.url) window.location.href = data.url
    },
    onError: err => toast.error(err.message),
    onSettled: () => setPendingPriceId(null)
  })

  const change = useSafeActionMutation(changePlanAction, {
    onSuccess: () => {
      toast.success('Plan change submitted. It will reflect once confirmed.')
      refetchOverview()
    },
    onError: err => toast.error(err.message),
    onSettled: () => setPendingPriceId(null)
  })

  const cancel = useSafeActionMutation(cancelSubscriptionAction, {
    onSuccess: () => {
      toast.success('Subscription will end at the end of the current period.')
      refetchOverview()
    },
    onError: err => toast.error(err.message)
  })

  const resume = useSafeActionMutation(resumeSubscriptionAction, {
    onSuccess: () => {
      toast.success('Subscription resumed.')
      refetchOverview()
    },
    onError: err => toast.error(err.message)
  })

  if (overview.isLoading || plans.isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <Loader2 className="text-primary h-6 w-6 animate-spin" />
      </div>
    )
  }

  if (overview.isError || plans.isError) {
    return (
      <div className="border-destructive/30 bg-destructive/5 text-destructive flex items-center gap-2 rounded-lg border p-4">
        <AlertCircle className="h-5 w-5" />
        <span>Failed to load billing information.</span>
      </div>
    )
  }

  const subscription = overview.data?.subscription ?? null
  const invoices = overview.data?.invoices ?? []
  const availablePlans = plans.data ?? []

  function onSelectPlan(priceId: string) {
    setPendingPriceId(priceId)
    if (subscription && subscription.status !== 'trialing') {
      change.mutate({ priceId })
    } else {
      checkout.mutate({ priceId })
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <CurrentSubscriptionCard
        subscription={subscription}
        onCancel={() => cancel.mutate(undefined)}
        onResume={() => resume.mutate(undefined)}
        cancelPending={cancel.isPending}
        resumePending={resume.isPending}
      />
      <PlanGrid
        plans={availablePlans}
        currentPriceId={subscription?.priceId ?? null}
        pendingPriceId={pendingPriceId}
        onSelect={onSelectPlan}
      />
      <InvoiceHistoryTable invoices={invoices} />
    </div>
  )
}

export { Button }
