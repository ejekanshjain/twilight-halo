'use client'

import { Check, Minus, X } from 'lucide-react'
import { Badge } from '~/components/ui/badge'
import { cn } from '~/lib/cn'
import { features } from '~/lib/features'
import { type PublicPlan } from '~/lib/public-pricing'
import { getFeatureLabel } from '~/lib/public-pricing-client'

function renderFeatureValue(value: boolean | number | undefined) {
  if (value === true || value === undefined) {
    return (
      <span className="inline-flex items-center justify-center">
        <Check className="text-success h-5 w-5" aria-hidden="true" />
        <span className="sr-only">Included</span>
      </span>
    )
  }

  if (value === false) {
    return (
      <span className="inline-flex items-center justify-center">
        <X className="text-muted-foreground/50 h-5 w-5" aria-hidden="true" />
        <span className="sr-only">Not included</span>
      </span>
    )
  }

  if (typeof value === 'number') {
    if (value < 0) {
      return (
        <span className="bg-muted text-foreground inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium">
          <Minus className="h-3.5 w-3.5" aria-hidden="true" /> Unlimited
        </span>
      )
    }

    if (value === 0) {
      return (
        <span className="inline-flex items-center justify-center">
          <X className="text-muted-foreground/50 h-5 w-5" aria-hidden="true" />
          <span className="sr-only">Not included</span>
        </span>
      )
    }

    return (
      <span className="bg-muted text-foreground inline-flex items-center rounded-md px-2 py-1 text-xs font-medium">
        Up to {value}
      </span>
    )
  }

  return <span className="text-muted-foreground">-</span>
}

export function PricingComparison({ plans }: { plans: PublicPlan[] }) {
  const popularPlanId = plans.find(p => p.popular)?.id

  return (
    <section className="container mx-auto px-4 pb-24 md:px-0">
      <div className="mx-auto max-w-5xl text-center">
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
          Plans and Feature Comparison
        </h2>
        <p className="text-muted-foreground mx-auto mt-4 max-w-3xl text-lg">
          Compare every plan side-by-side. Prices are shown above.
        </p>
      </div>

      <div className="bg-background mt-10 overflow-hidden rounded-2xl border">
        <table className="w-full table-fixed border-collapse">
          <thead className="bg-background/90 supports-backdrop-filter:bg-background/70 top-14 z-20 backdrop-blur">
            <tr className="border-b">
              <th
                scope="col"
                className="bg-background/90 supports-backdrop-filter:bg-background/70 w-[28%] border-r px-3 py-4 text-left align-bottom"
              >
                <div className="flex flex-col gap-1">
                  <span className="text-sm font-semibold">Features</span>
                </div>
              </th>

              {plans.map(plan => {
                const isPopular = popularPlanId === plan.id

                return (
                  <th
                    key={plan.id}
                    scope="col"
                    className={cn(
                      'px-4 py-4 text-center align-bottom text-sm font-semibold',
                      isPopular && 'bg-primary/5'
                    )}
                  >
                    <div className="mx-auto flex max-w-40 flex-col items-center gap-1">
                      <span className="leading-tight wrap-break-word">
                        {plan.name}
                      </span>
                      {isPopular && (
                        <Badge variant="default" className="h-5">
                          Popular
                        </Badge>
                      )}
                    </div>
                  </th>
                )
              })}
            </tr>
          </thead>

          <tbody>
            {features.map((feature, index) => (
              <tr
                key={feature.key}
                className={cn(
                  'border-b last:border-b-0',
                  index % 2 === 0 && 'bg-muted/15'
                )}
              >
                <td className="border-r px-3 py-4 align-top">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm leading-tight font-medium">
                      {getFeatureLabel(feature.key)}
                    </span>
                    <p
                      className="text-muted-foreground text-xs leading-snug wrap-break-word whitespace-normal"
                      style={{
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden'
                      }}
                    >
                      {feature.description}
                    </p>
                  </div>
                </td>

                {plans.map(plan => {
                  const isPopular = popularPlanId === plan.id

                  return (
                    <td
                      key={plan.id}
                      className={cn(
                        'px-4 py-4 text-center align-middle',
                        isPopular && 'bg-primary/5'
                      )}
                    >
                      {renderFeatureValue(plan.features[feature.key])}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
