'use client'

import { Check, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle
} from '~/components/ui/card'
import { Tabs, TabsList, TabsTrigger } from '~/components/ui/tabs'
import { cn } from '~/lib/cn'

type Price = {
  id: string
  currencyCode: string
  cycle: 'monthly' | 'annual' | string
  displayAmount: string
  stripePriceId: string | null
  razorpayPlanId: string | null
}

type Plan = {
  id: string
  name: string
  description: string | null
  popular: boolean
  prices: Price[]
}

export function PlanGrid({
  plans,
  currentPriceId,
  pendingPriceId,
  onSelect
}: {
  plans: Plan[]
  currentPriceId: string | null
  pendingPriceId: string | null
  onSelect: (priceId: string) => void
}) {
  const allCurrencies = Array.from(
    new Set(plans.flatMap(p => p.prices.map(pr => pr.currencyCode)))
  )
  const [currency, setCurrency] = useState(allCurrencies[0] ?? 'USD')
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly')

  if (plans.length === 0) {
    return (
      <div className="text-muted-foreground rounded-lg border border-dashed p-8 text-center">
        No paid plans configured yet.
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">Available plans</h2>
        <div className="flex items-center gap-3">
          {allCurrencies.length > 1 ? (
            <Tabs value={currency} onValueChange={v => setCurrency(v)}>
              <TabsList>
                {allCurrencies.map(c => (
                  <TabsTrigger key={c} value={c}>
                    {c}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          ) : null}
          <Tabs
            value={cycle}
            onValueChange={v => setCycle(v as 'monthly' | 'annual')}
          >
            <TabsList>
              <TabsTrigger value="monthly">Monthly</TabsTrigger>
              <TabsTrigger value="annual">Annual</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {plans.map(plan => {
          const price = plan.prices.find(
            p => p.currencyCode === currency && p.cycle === cycle
          )
          const isCurrent = !!price && price.id === currentPriceId
          const isPending = !!price && price.id === pendingPriceId
          return (
            <Card
              key={plan.id}
              className={cn(
                'flex flex-col',
                plan.popular && 'border-primary shadow-md'
              )}
            >
              <CardHeader>
                <div className="flex items-center justify-between gap-2">
                  <CardTitle>{plan.name}</CardTitle>
                  {plan.popular ? <Badge>Popular</Badge> : null}
                </div>
                <CardDescription>{plan.description}</CardDescription>
              </CardHeader>
              <CardContent className="flex-1">
                {price ? (
                  <div>
                    <span className="text-3xl font-bold">
                      {price.currencyCode} {price.displayAmount}
                    </span>
                    <span className="text-muted-foreground ml-1 text-sm">
                      / {cycle === 'annual' ? 'year' : 'month'}
                    </span>
                  </div>
                ) : (
                  <div className="text-muted-foreground text-sm">
                    Not available in {currency} {cycle}
                  </div>
                )}
              </CardContent>
              <CardFooter>
                {isCurrent ? (
                  <Button variant="outline" disabled className="w-full">
                    <Check className="mr-2 h-4 w-4" />
                    Current plan
                  </Button>
                ) : (
                  <Button
                    className="w-full"
                    disabled={!price || isPending || pendingPriceId !== null}
                    onClick={() => price && onSelect(price.id)}
                  >
                    {isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Processing...
                      </>
                    ) : currentPriceId ? (
                      'Switch to this plan'
                    ) : (
                      'Choose plan'
                    )}
                  </Button>
                )}
              </CardFooter>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
