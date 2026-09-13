'use client'

import { ArrowRight, Check, Shield, Star, X, Zap } from 'lucide-react'
import { motion, useInView } from 'motion/react'
import Link from 'next/link'
import { useRef } from 'react'
import { Button } from '~/components/ui/button'
import { usePricingSelector } from '~/hooks/use-pricing-selector'
import { cn } from '~/lib/cn'
import { features } from '~/lib/features'
import { formatCurrency } from '~/lib/format-currency'
import { money } from '~/lib/money'
import { getFeatureLabel, type PublicPlan } from '~/lib/public-pricing-client'
import { siteConfig } from '~/lib/siteConfig'
import { marketingDelay, marketingInView, marketingReveal } from './motion'
import { SectionHeader } from './section-header'

const planIcons = [Zap, Star, Shield]

export function PricingSection({
  plans,
  showComparisonLink = false
}: {
  plans: PublicPlan[]
  showComparisonLink?: boolean
}) {
  const {
    cycle,
    setCycle,
    currency,
    setCurrency,
    availableCycles,
    availableCurrencies,
    getPlanPrice
  } = usePricingSelector(plans)
  const { section } = siteConfig.pricing
  const copy = siteConfig.marketing.pricing
  const showCurrencySelector = availableCurrencies.length > 1
  const pricingInViewRef = useRef<HTMLDivElement>(null)
  const isPricingInView = useInView(pricingInViewRef, marketingInView)

  return (
    <section
      className="bg-background relative scroll-mt-(--marketing-header-height) overflow-hidden py-12"
      id="pricing"
    >
      <div
        className="bg-primary/5 absolute top-1/4 -left-20 -z-10 h-75 w-75 rounded-full blur-[80px]"
        aria-hidden="true"
      />
      <div
        className="bg-success/5 absolute -right-20 bottom-1/4 -z-10 h-75 w-75 rounded-full blur-[80px]"
        aria-hidden="true"
      />

      <div className="relative z-10 container mx-auto px-6 md:px-12">
        <div
          ref={pricingInViewRef}
          className="h-px w-full"
          aria-hidden="true"
        />
        <SectionHeader
          title={section.title}
          description={section.description}
          accentColor="green"
          className="mb-2"
        />
        {availableCycles.length > 1 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={
              isPricingInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 10 }
            }
            transition={marketingReveal()}
            className="mb-12 flex justify-center"
          >
            <div
              role="group"
              aria-label={copy.billingCycleLabel}
              className="border-border bg-muted/50 dark:bg-card flex items-center rounded-xl border p-1"
            >
              {availableCycles.includes('monthly') && (
                <button
                  type="button"
                  onClick={() => setCycle('monthly')}
                  aria-pressed={cycle === 'monthly'}
                  className={cn(
                    'hover:text-foreground focus-visible:ring-ring/50 rounded-lg px-5 py-1.5 text-[11px] font-bold transition-[background-color,box-shadow,color] focus-visible:ring-3 focus-visible:outline-none',
                    cycle === 'monthly'
                      ? 'bg-background text-foreground dark:bg-muted shadow-sm'
                      : 'text-muted-foreground'
                  )}
                >
                  {section.billing.monthly}
                </button>
              )}
              {availableCycles.includes('annual') && (
                <button
                  type="button"
                  onClick={() => setCycle('annual')}
                  aria-pressed={cycle === 'annual'}
                  className={cn(
                    'hover:text-foreground focus-visible:ring-ring/50 rounded-lg px-5 py-1.5 text-[11px] font-bold transition-[background-color,box-shadow,color] focus-visible:ring-3 focus-visible:outline-none',
                    cycle === 'annual'
                      ? 'bg-background text-foreground dark:bg-muted shadow-sm'
                      : 'text-muted-foreground'
                  )}
                >
                  {section.billing.annual}{' '}
                  <span className="text-success ml-1 text-[9px]">
                    {section.billing.discount}
                  </span>
                </button>
              )}
            </div>
          </motion.div>
        )}

        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:gap-8">
          {plans.map((plan, index) => {
            const price = getPlanPrice(plan)
            const isPopular = plan.popular
            const PlanIcon = planIcons[index]

            return (
              <div
                key={plan.id}
                className={cn(isPopular && 'relative z-20 md:scale-105')}
              >
                <motion.article
                  initial={{ opacity: 0, y: 20 }}
                  animate={
                    isPricingInView
                      ? { opacity: 1, y: 0 }
                      : { opacity: 0, y: 20 }
                  }
                  transition={marketingReveal(index * marketingDelay.stagger)}
                  className={cn(
                    'relative flex flex-col rounded-[2rem] border p-5',
                    isPopular
                      ? 'border-success/30 bg-background shadow-success/10 dark:bg-card/50 shadow-2xl'
                      : 'border-border bg-background dark:bg-card transition-[border-color,box-shadow] duration-500 hover:shadow-lg'
                  )}
                >
                  {isPopular && (
                    <p className="bg-success text-success-foreground shadow-success/30 absolute -top-3 left-1/2 -translate-x-1/2 rounded-full px-3 py-0.5 text-[8px] font-black tracking-widest uppercase shadow-lg">
                      {copy.popular}
                    </p>
                  )}

                  <div className="mb-4">
                    <div className="mb-1 flex items-center gap-2">
                      {PlanIcon && (
                        <PlanIcon
                          className={cn(
                            'h-3.5 w-3.5',
                            index === 1 ? 'text-success' : 'text-primary'
                          )}
                          aria-hidden="true"
                        />
                      )}
                      <h3 className="text-foreground text-lg font-bold tracking-tight">
                        {plan.name}
                      </h3>
                    </div>
                    {plan.description && (
                      <p className="text-muted-foreground text-[12px] leading-relaxed font-medium">
                        {plan.description}
                      </p>
                    )}
                  </div>

                  <div className="mb-4">
                    <p className="flex items-baseline gap-1">
                      {price && !money(price.displayAmount).isZero() ? (
                        <>
                          <span className="text-foreground text-[32px] font-bold tracking-tighter tabular-nums">
                            {formatCurrency(
                              price.currencyCode,
                              price.displayAmount
                            )}
                          </span>
                          <span className="text-muted-foreground text-[13px] font-bold">
                            /
                            {cycle === 'monthly'
                              ? copy.monthlySuffix
                              : copy.annualSuffix}
                          </span>
                        </>
                      ) : (
                        <span className="text-foreground text-[32px] font-bold tracking-tighter">
                          {copy.customPrice}
                        </span>
                      )}
                    </p>
                  </div>

                  <Button
                    asChild
                    className={cn(
                      'mb-6 h-9 w-full rounded-full text-[12px] font-bold transition-[background-color,border-color,box-shadow,translate] hover:-translate-y-0.5',
                      isPopular
                        ? 'bg-success text-success-foreground shadow-success/20 hover:bg-success/90 shadow-lg'
                        : 'border-border bg-muted/50 text-foreground hover:bg-muted dark:bg-card dark:hover:bg-muted border'
                    )}
                  >
                    <Link href="/login">{copy.getStarted}</Link>
                  </Button>

                  <div className="flex-1 space-y-3">
                    <p className="text-foreground text-[9px] font-black tracking-widest uppercase opacity-40">
                      {copy.includes}
                    </p>
                    <ul className="space-y-1.5">
                      {features.map(f => {
                        const hasFeature = plan.features[f.key] ?? false
                        let displayValue = hasFeature?.toString()
                        // -1 is the unlimited sentinel used by plan limits.
                        const isCheck =
                          hasFeature === true ||
                          (typeof hasFeature === 'number' && hasFeature !== 0)

                        if (typeof hasFeature === 'number') {
                          if (hasFeature === -1) displayValue = copy.unlimited
                          else displayValue = `${hasFeature}`
                        }

                        return (
                          <li key={f.key} className="flex items-start gap-2.5">
                            <span
                              className={cn(
                                'mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full',
                                isCheck
                                  ? 'bg-success/10 text-success'
                                  : 'bg-muted text-muted-foreground opacity-50'
                              )}
                            >
                              {isCheck ? (
                                <Check
                                  className="h-2 w-2 stroke-3"
                                  aria-hidden="true"
                                />
                              ) : (
                                <X className="h-2 w-2" aria-hidden="true" />
                              )}
                              <span className="sr-only">
                                {isCheck
                                  ? copy.comparison.included
                                  : copy.comparison.notIncluded}
                              </span>
                            </span>
                            <span className="flex flex-col">
                              <span
                                className={cn(
                                  'text-[12px] font-medium',
                                  isCheck
                                    ? 'text-foreground'
                                    : 'text-muted-foreground line-through opacity-50'
                                )}
                              >
                                {getFeatureLabel(f.key)}
                              </span>
                              {typeof hasFeature === 'number' &&
                                hasFeature !== 0 && (
                                  <span className="text-success text-[9px] font-bold">
                                    {displayValue} {copy.includedSuffix}
                                  </span>
                                )}
                            </span>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                </motion.article>
              </div>
            )
          })}
        </div>

        {showComparisonLink && (
          <div className="mt-10 flex justify-center">
            <Link
              href="/pricing#plan-comparison"
              className="text-primary group focus-visible:ring-ring/50 inline-flex items-center gap-2 rounded-sm text-sm font-bold transition-[gap] hover:gap-3 focus-visible:ring-3 focus-visible:outline-none"
            >
              {copy.comparisonCta}
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        )}

        {showCurrencySelector && (
          <div className="mt-10 flex justify-end">
            <div
              role="group"
              aria-label={copy.currencyLabel}
              className="border-border bg-muted/50 dark:bg-card flex items-center rounded-xl border p-1"
            >
              {availableCurrencies.map(code => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  aria-pressed={currency === code}
                  className={cn(
                    'hover:text-foreground focus-visible:ring-ring/50 rounded-lg px-4 py-1.5 text-[11px] font-bold transition-[background-color,box-shadow,color] focus-visible:ring-3 focus-visible:outline-none',
                    currency === code
                      ? 'bg-background text-foreground dark:bg-muted shadow-sm'
                      : 'text-muted-foreground'
                  )}
                >
                  <span translate="no">{code}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
