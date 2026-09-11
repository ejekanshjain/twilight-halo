import { Check, Minus, X } from 'lucide-react'
import { Badge } from '~/components/ui/badge'
import { cn } from '~/lib/cn'
import { features } from '~/lib/features'
import { getFeatureLabel, type PublicPlan } from '~/lib/public-pricing-client'
import { siteConfig } from '~/lib/siteConfig'

const copy = siteConfig.marketing.pricing.comparison

function renderFeatureValue(value: boolean | number | undefined) {
  if (value === true) {
    return (
      <span className="inline-flex items-center justify-center">
        <Check className="text-success h-5 w-5" aria-hidden="true" />
        <span className="sr-only">{copy.included}</span>
      </span>
    )
  }

  if (value === false || value === undefined) {
    return (
      <span className="inline-flex items-center justify-center">
        <X className="text-muted-foreground/50 h-5 w-5" aria-hidden="true" />
        <span className="sr-only">{copy.notIncluded}</span>
      </span>
    )
  }

  if (typeof value === 'number') {
    if (value < 0) {
      return (
        <span className="bg-muted text-foreground inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium tabular-nums">
          <Minus className="h-3.5 w-3.5" aria-hidden="true" /> {copy.unlimited}
        </span>
      )
    }

    if (value === 0) {
      return (
        <span className="inline-flex items-center justify-center">
          <X className="text-muted-foreground/50 h-5 w-5" aria-hidden="true" />
          <span className="sr-only">{copy.notIncluded}</span>
        </span>
      )
    }

    return (
      <span className="bg-muted text-foreground inline-flex items-center rounded-md px-2 py-1 text-xs font-medium tabular-nums">
        {copy.upTo} {value}
      </span>
    )
  }

  return null
}

export function PricingComparison({ plans }: { plans: PublicPlan[] }) {
  const popularPlanId = plans.find(p => p.popular)?.id

  return (
    <section
      id="plan-comparison"
      className="container mx-auto scroll-mt-(--marketing-header-height) px-4 pb-24 md:px-0"
    >
      <div className="mx-auto max-w-5xl text-center">
        <h2
          id="plan-comparison-title"
          className="text-3xl font-bold tracking-tight text-balance sm:text-4xl"
        >
          {copy.title}
        </h2>
        <p className="text-muted-foreground mx-auto mt-4 max-w-3xl text-lg text-pretty">
          {copy.description}
        </p>
      </div>

      <div
        role="region"
        aria-labelledby="plan-comparison-title"
        tabIndex={0}
        className="bg-background focus-visible:ring-ring/50 mt-10 overflow-x-auto rounded-2xl border focus-visible:ring-3 focus-visible:outline-none"
      >
        <table
          className="w-full min-w-3xl table-fixed border-collapse"
          aria-labelledby="plan-comparison-title"
        >
          <thead>
            <tr className="border-b">
              <th
                scope="col"
                className="w-7/25 border-r px-3 py-4 text-left align-bottom"
              >
                <span className="text-sm font-semibold">
                  {copy.featureColumn}
                </span>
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
                        <Badge variant="success" className="h-5">
                          {copy.popular}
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
                <th
                  scope="row"
                  className="border-r px-3 py-4 text-left align-top"
                >
                  <div className="flex flex-col gap-1.5">
                    <span className="text-sm leading-tight font-medium">
                      {getFeatureLabel(feature.key)}
                    </span>
                    <p className="text-muted-foreground line-clamp-2 text-xs leading-snug wrap-break-word whitespace-normal">
                      {feature.description}
                    </p>
                  </div>
                </th>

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
