'use client'

import { Check, Shield, Star, X, Zap } from 'lucide-react'
import { motion } from 'motion/react'
import Link from 'next/link'
import { Button } from '~/components/ui/button'
import { usePricingSelector } from '~/hooks/use-pricing-selector'
import { cn } from '~/lib/cn'
import { features } from '~/lib/features'
import { formatCurrency } from '~/lib/format-currency'
import { getFeatureLabel, type PublicPlan } from '~/lib/public-pricing-client'
import { siteConfig } from '~/lib/siteConfig'
import { SectionHeader } from './section-header'

export function PricingSection({ plans }: { plans: PublicPlan[] }) {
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
  const showCurrencySelector = availableCurrencies.length > 1

  return (
    <section
      className="relative overflow-hidden bg-white py-12 dark:bg-[#0A0A0A]"
      id="pricing"
    >
      {/* Ambient background glows */}
      <div className="absolute top-1/4 -left-20 -z-10 h-75 w-75 rounded-full bg-[#FF5A26]/5 blur-[80px]" />
      <div className="absolute -right-20 bottom-1/4 -z-10 h-75 w-75 rounded-full bg-[#22C55E]/5 blur-[80px]" />

      <div className="relative z-10 container mx-auto px-6 md:px-12">
        {/* Section Header */}
        <SectionHeader
          title={section.title as any}
          description={section.description}
          accentColor="green"
          className="mb-2"
        />
        {/* Billing cycle selector */}
        {availableCycles.length > 1 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1, duration: 0.5 }}
            className="mb-12 flex justify-center"
          >
            <div
              role="group"
              aria-label="Billing cycle"
              className="relative flex items-center rounded-xl border border-zinc-200 bg-[#FAFAFA] p-1 dark:border-zinc-800 dark:bg-zinc-900"
            >
              {availableCycles.includes('monthly') && (
                <button
                  type="button"
                  onClick={() => setCycle('monthly')}
                  aria-pressed={cycle === 'monthly'}
                  className={cn(
                    'relative z-10 rounded-lg px-5 py-1.5 text-[11px] font-bold transition-all',
                    cycle === 'monthly'
                      ? 'bg-white text-[#0A0A0A] shadow-sm dark:bg-zinc-800 dark:text-white'
                      : 'text-[#71717A]'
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
                    'relative z-10 rounded-lg px-5 py-1.5 text-[11px] font-bold transition-all',
                    cycle === 'annual'
                      ? 'bg-white text-[#0A0A0A] shadow-sm dark:bg-zinc-800 dark:text-white'
                      : 'text-[#71717A]'
                  )}
                >
                  {section.billing.annual}{' '}
                  <span className="ml-1 text-[9px] text-[#22C55E]">
                    {section.billing.discount}
                  </span>
                </button>
              )}
            </div>
          </motion.div>
        )}

        {/* Pricing Cards Grid */}
        <div className="mt-12 grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:gap-8">
          {plans.map((plan, index) => {
            const price = getPlanPrice(plan)
            const isPopular = plan.popular

            return (
              <motion.div
                key={plan.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{
                  delay: index * 0.1,
                  duration: 0.5,
                  ease: [0.16, 1, 0.3, 1]
                }}
                className={cn(
                  'relative flex flex-col rounded-[2rem] border p-5 transition-all duration-500',
                  isPopular
                    ? 'z-20 scale-105 border-[#22C55E]/30 bg-white shadow-[0_20px_40px_-10px_rgba(34,197,94,0.1)] dark:bg-zinc-900/50'
                    : 'border-zinc-100 bg-white hover:border-zinc-200 hover:shadow-lg dark:border-zinc-800 dark:bg-[#0A0A0A] dark:hover:border-zinc-700'
                )}
              >
                {isPopular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 rounded-full bg-[#22C55E] px-3 py-0.5 text-[8px] font-black tracking-widest text-white uppercase shadow-lg shadow-[#22C55E]/30">
                    Most Popular
                  </div>
                )}

                <div className="mb-4">
                  <div className="mb-1 flex items-center gap-2">
                    {index === 0 && (
                      <Zap className="h-3.5 w-3.5 text-[#FF5A26]" />
                    )}
                    {index === 1 && (
                      <Star className="h-3.5 w-3.5 text-[#22C55E]" />
                    )}
                    {index === 2 && (
                      <Shield className="h-3.5 w-3.5 text-[#FF5A26]" />
                    )}
                    <h3 className="text-lg font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                      {plan.name}
                    </h3>
                  </div>
                  {plan.description && (
                    <p className="text-[12px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                      {plan.description}
                    </p>
                  )}
                </div>

                <div className="mb-4">
                  <div className="flex items-baseline gap-1">
                    {price &&
                    price.displayAmount !== '0' &&
                    price.displayAmount !== '0.00' ? (
                      <>
                        <span className="text-[32px] font-bold tracking-tighter text-[#0A0A0A] dark:text-white">
                          {formatCurrency(
                            price.currencyCode,
                            price.displayAmount
                          )}
                        </span>
                        <span className="text-[13px] font-bold text-[#71717A]">
                          /{cycle === 'monthly' ? 'mo' : 'yr'}
                        </span>
                      </>
                    ) : (
                      <span className="text-[32px] font-bold tracking-tighter text-[#0A0A0A] dark:text-white">
                        Custom
                      </span>
                    )}
                  </div>
                </div>

                <Button
                  asChild
                  className={cn(
                    'mb-6 h-9 w-full rounded-full text-[12px] font-bold transition-all hover:-translate-y-0.5',
                    isPopular
                      ? 'bg-[#22C55E] text-white shadow-lg shadow-[#22C55E]/20 hover:bg-[#22C55E]/90'
                      : 'border border-zinc-200 bg-zinc-50 text-[#0A0A0A] hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-white dark:hover:bg-zinc-800'
                  )}
                >
                  <Link href="/login">Get started</Link>
                </Button>

                <div className="flex-1 space-y-3">
                  <p className="text-[9px] font-black tracking-widest text-[#0A0A0A] uppercase opacity-40 dark:text-white">
                    Includes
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
                        if (hasFeature === -1) displayValue = 'Unlimited'
                        else displayValue = `${hasFeature}`
                      }

                      return (
                        <li key={f.key} className="flex items-start gap-2.5">
                          <div
                            className={cn(
                              'mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full transition-colors',
                              isCheck
                                ? 'bg-[#22C55E]/10 text-[#22C55E]'
                                : 'bg-zinc-100 text-zinc-400 opacity-50 dark:bg-zinc-800'
                            )}
                          >
                            {isCheck ? (
                              <Check className="h-2 w-2 stroke-3" />
                            ) : (
                              <X className="h-2 w-2" />
                            )}
                          </div>
                          <div className="flex flex-col">
                            <span
                              className={cn(
                                'text-[12px] font-medium transition-colors',
                                isCheck
                                  ? 'text-[#0A0A0A] dark:text-white'
                                  : 'text-[#71717A] line-through opacity-50'
                              )}
                            >
                              {getFeatureLabel(f.key)}
                            </span>
                            {typeof hasFeature === 'number' &&
                              hasFeature !== 0 && (
                                <span className="text-[9px] font-bold text-[#22C55E]">
                                  {displayValue} included
                                </span>
                              )}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              </motion.div>
            )
          })}
        </div>

        {showCurrencySelector && (
          <div className="mt-10 flex justify-end">
            <div
              role="group"
              aria-label="Currency"
              className="relative flex items-center rounded-xl border border-zinc-200 bg-[#FAFAFA] p-1 dark:border-zinc-800 dark:bg-zinc-900"
            >
              {availableCurrencies.map(code => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  aria-pressed={currency === code}
                  className={cn(
                    'relative z-10 rounded-lg px-4 py-1.5 text-[11px] font-bold transition-all',
                    currency === code
                      ? 'bg-white text-[#0A0A0A] shadow-sm dark:bg-zinc-800 dark:text-white'
                      : 'text-[#71717A]'
                  )}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
