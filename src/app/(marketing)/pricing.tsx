'use client'

import { Check, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '~/components/ui/button'
import { Card } from '~/components/ui/card'
import { cn } from '~/lib/cn'
import { features } from '~/lib/features'
import { formatCurrency } from '~/lib/format-currency'

type PlanPrice = {
  id: string
  currencyCode: string
  cycle: string
  displayAmount: string
}
type Plan = {
  id: string
  name: string
  description: string | null
  popular: boolean | null
  features: Record<string, any>
  prices: PlanPrice[]
}

export function PricingSection({ plans }: { plans: Plan[] }) {
  const availableCycles = useMemo(() => {
    const set = new Set<string>()
    for (const plan of plans) {
      for (const price of plan.prices) set.add(price.cycle)
    }

    const order = ['monthly', 'annual']
    return Array.from(set).sort((a, b) => {
      const ai = order.indexOf(a)
      const bi = order.indexOf(b)
      if (ai === -1 && bi === -1) return a.localeCompare(b)
      if (ai === -1) return 1
      if (bi === -1) return -1
      return ai - bi
    })
  }, [plans])

  const [cycle, setCycle] = useState<'monthly' | 'annual'>(() =>
    availableCycles.includes('monthly')
      ? 'monthly'
      : availableCycles.includes('annual')
        ? 'annual'
        : 'monthly'
  )

  const availableCurrencies = useMemo(() => {
    const set = new Set<string>()
    for (const plan of plans) {
      for (const price of plan.prices) {
        if (price.cycle === cycle) set.add(price.currencyCode)
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [plans, cycle])

  const [currency, setCurrency] = useState<string>(
    () => availableCurrencies[0] ?? 'NA'
  )

  useEffect(() => {
    if (availableCycles.length === 0) return
    if (!availableCycles.includes(cycle)) {
      const next = availableCycles[0]
      if (next === 'monthly' || next === 'annual') setCycle(next)
    }
  }, [availableCycles, cycle])

  useEffect(() => {
    if (availableCurrencies.length === 0) return
    if (!availableCurrencies.includes(currency)) {
      setCurrency(availableCurrencies[0]!)
    }
  }, [availableCurrencies, currency])

  return (
    <section className="container mx-auto px-4 py-24 md:px-0" id="pricing">
      <div className="mx-auto mb-16 max-w-4xl text-center">
        <h2 className="mb-4 text-3xl font-bold tracking-tight sm:text-4xl">
          Simple, transparent pricing
        </h2>
        <p className="text-muted-foreground mb-8 text-lg">
          Choose the perfect plan for your restaurant needs. Upgrade or
          downgrade at any time.
        </p>

        <div className="relative flex flex-col items-center gap-6 sm:flex-row sm:justify-center">
          <div className="bg-muted/50 inline-flex rounded-lg border p-1">
            {availableCycles.includes('monthly') && (
              <button
                onClick={() => setCycle('monthly')}
                className={cn(
                  'rounded-md px-6 py-2 text-sm font-medium transition-colors',
                  cycle === 'monthly'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Monthly
              </button>
            )}
            {availableCycles.includes('annual') && (
              <button
                onClick={() => setCycle('annual')}
                className={cn(
                  'rounded-md px-6 py-2 text-sm font-medium transition-colors',
                  cycle === 'annual'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                Annual{' '}
                <span className="text-success ml-1 block text-[10px] font-bold tracking-wider uppercase sm:inline">
                  Save 17%
                </span>
              </button>
            )}
          </div>

          {availableCurrencies.length > 1 && (
            <div className="bg-muted/50 inline-flex rounded-lg border p-1 sm:absolute sm:right-0">
              {availableCurrencies.map(code => (
                <button
                  key={code}
                  onClick={() => setCurrency(code)}
                  className={cn(
                    'rounded-md px-4 py-2 text-sm font-medium transition-colors',
                    currency === code
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {code}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3 xl:gap-12">
        {plans.map(plan => {
          const price = plan.prices.find(
            p => p.currencyCode === currency && p.cycle === cycle
          )

          return (
            <Card
              key={plan.id}
              className={cn(
                'relative flex flex-col overflow-visible p-8 transition-all duration-200 hover:shadow-lg',
                plan.popular
                  ? 'border-primary z-10 border-2 shadow-lg md:scale-105'
                  : 'border-border'
              )}
            >
              {plan.popular && (
                <div className="bg-primary text-primary-foreground absolute -top-4 right-0 left-0 mx-auto w-fit rounded-full px-4 py-1 text-xs font-medium">
                  Most Popular
                </div>
              )}

              <div className="mb-6">
                <h3 className="text-2xl font-bold">{plan.name}</h3>
                {plan.description && (
                  <p className="text-muted-foreground mt-2 min-h-10 text-sm">
                    {plan.description}
                  </p>
                )}
              </div>

              <div className="mb-8 flex items-baseline gap-1">
                {price &&
                price.displayAmount !== '0' &&
                price.displayAmount !== '0.00' ? (
                  <>
                    <span className="text-4xl font-bold">
                      {formatCurrency(price.currencyCode, price.displayAmount)}
                    </span>
                    <span className="text-muted-foreground text-sm font-medium">
                      /{cycle === 'monthly' ? 'mo' : 'yr'}
                    </span>
                  </>
                ) : (
                  <span className="text-4xl font-bold">Custom</span>
                )}
              </div>

              <Button
                variant={plan.popular ? 'default' : 'outline'}
                className="mb-8 w-full"
              >
                Get Started
              </Button>

              <div className="flex-1 space-y-4">
                <p className="text-sm font-medium">Features included:</p>
                <ul className="space-y-3">
                  {features.map(f => {
                    const hasFeature = plan.features[f.key]

                    let displayValue = hasFeature
                    let isCheck = hasFeature === true

                    if (typeof hasFeature === 'number') {
                      if (hasFeature === -1) displayValue = 'Unlimited'
                      else displayValue = `Up to ${hasFeature}`
                      isCheck = hasFeature > 0
                    }

                    return (
                      <li
                        key={f.key}
                        className="text-muted-foreground flex gap-3 text-sm"
                      >
                        {isCheck ? (
                          <Check className="text-primary h-5 w-5 shrink-0" />
                        ) : hasFeature === false || hasFeature === 0 ? (
                          <X className="text-muted-foreground/40 h-5 w-5 shrink-0" />
                        ) : (
                          <Check className="text-primary h-5 w-5 shrink-0" />
                        )}
                        <span className="flex flex-col">
                          <span
                            className={cn(
                              !isCheck &&
                                (hasFeature === false || hasFeature === 0) &&
                                'line-through opacity-50'
                            )}
                          >
                            {f.key
                              .split('_')
                              .slice(1)
                              .map(
                                (w: string) =>
                                  w.charAt(0).toUpperCase() + w.slice(1)
                              )
                              .join(' ')}
                          </span>
                          {typeof hasFeature === 'number' && hasFeature > 0 && (
                            <span className="xs text-foreground font-medium">
                              {displayValue}
                            </span>
                          )}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </Card>
          )
        })}
      </div>
    </section>
  )
}
