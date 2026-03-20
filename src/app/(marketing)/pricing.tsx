/**
 * @fileoverview Pricing section component with plan selection and pricing display.
 *
 * Interactive pricing table that allows users to:
 * - Toggle between monthly and annual billing cycles
 * - Choose between USD and INR currencies
 * - Compare features across different plans
 * - See discounts for annual billing
 *
 * Fetches feature definitions from the features list for comparison display.
 *
 * @module app/(marketing)/pricing
 */

'use client'

import { Check, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '~/components/ui/button'
import { Card } from '~/components/ui/card'
import { cn } from '~/lib/cn'
import { features } from '~/lib/features'

/**
 * Type for pricing information per plan and cycle
 */
type PlanPrice = {
  id: string
  currencyCode: string
  cycle: string
  displayAmount: string
}

/**
 * Type for a subscription plan
 */
type Plan = {
  id: string
  name: string
  description: string | null
  popular: boolean | null
  features: Record<string, any>
  prices: PlanPrice[]
}

/**
 * Pricing Section Component
 *
 * Displays interactive pricing table with cycle and currency selection.
 * Compares features across plans with checkmarks and values.
 *
 * @param {Object} props - Component props
 * @param {Plan[]} props.plans - Array of plans to display
 * @returns {JSX.Element} Interactive pricing section
 */
export function PricingSection({ plans }: { plans: Plan[] }) {
  const [cycle, setCycle] = useState<'monthly' | 'annual'>('monthly')
  const [currency, setCurrency] = useState<'USD' | 'INR'>('USD')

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
          {/* Cycle Toggle */}
          <div className="bg-muted/50 inline-flex rounded-lg border p-1">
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
              <span className="ml-1 block text-[10px] font-bold tracking-wider text-green-500 uppercase sm:inline">
                Save 17%
              </span>
            </button>
          </div>

          {/* Currency Toggle */}
          <div className="bg-muted/50 inline-flex rounded-lg border p-1 sm:absolute sm:right-0">
            <button
              onClick={() => setCurrency('USD')}
              className={cn(
                'rounded-md px-4 py-2 text-sm font-medium transition-colors',
                currency === 'USD'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              USD
            </button>
            <button
              onClick={() => setCurrency('INR')}
              className={cn(
                'rounded-md px-4 py-2 text-sm font-medium transition-colors',
                currency === 'INR'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              INR
            </button>
          </div>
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
                      {currency === 'USD' ? '$' : '₹'}
                      {price.displayAmount}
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

                    // Specific displays for int values like max_restaurants
                    let displayValue = hasFeature
                    let isCheck = hasFeature === true

                    if (typeof hasFeature === 'number') {
                      if (hasFeature === -1 || hasFeature > 9999)
                        displayValue = 'Unlimited'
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
