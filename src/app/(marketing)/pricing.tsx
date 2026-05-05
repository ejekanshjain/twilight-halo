'use client'

import { motion } from 'framer-motion'
import { Check, Shield, Star, X, Zap } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { usePricingSelector } from '~/hooks/use-pricing-selector'
import { cn } from '~/lib/cn'
import { features } from '~/lib/features'
import { formatCurrency } from '~/lib/format-currency'
import { type PublicPlan } from '~/lib/public-pricing'
import { getFeatureLabel } from '~/lib/public-pricing-client'

export function PricingSection({ plans }: { plans: PublicPlan[] }) {
  const { cycle, setCycle, availableCycles, getPlanPrice } =
    usePricingSelector(plans)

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
        <div className="mx-auto mb-6 flex max-w-2xl flex-col items-center text-center">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            <h2 className="text-[2rem] leading-[1.1] font-bold tracking-tighter text-[#0A0A0A] md:text-[2.8rem] dark:text-white">
              Simple. <span className="text-[#22C55E]">Transparent.</span>{' '}
              <br className="hidden sm:block" />
              <span className="font-light text-[#A1A1AA]">
                Built for Growth.
              </span>
            </h2>
          </motion.div>
          <div className="mt-5 h-1 w-20 rounded-full bg-linear-to-r from-[#22C55E] to-transparent" />

          {/* Pricing Selectors */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1, duration: 0.5 }}
            className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:justify-center"
          >
            <div className="relative flex items-center rounded-xl border border-zinc-200 bg-[#FAFAFA] p-1 dark:border-zinc-800 dark:bg-zinc-900">
              {availableCycles.includes('monthly') && (
                <button
                  onClick={() => setCycle('monthly')}
                  className={cn(
                    'relative z-10 rounded-lg px-5 py-1.5 text-[11px] font-bold transition-all',
                    cycle === 'monthly'
                      ? 'bg-white text-[#0A0A0A] shadow-sm dark:bg-zinc-800 dark:text-white'
                      : 'text-[#71717A]'
                  )}
                >
                  Monthly
                </button>
              )}
              {availableCycles.includes('annual') && (
                <button
                  onClick={() => setCycle('annual')}
                  className={cn(
                    'relative z-10 rounded-lg px-5 py-1.5 text-[11px] font-bold transition-all',
                    cycle === 'annual'
                      ? 'bg-white text-[#0A0A0A] shadow-sm dark:bg-zinc-800 dark:text-white'
                      : 'text-[#71717A]'
                  )}
                >
                  Annual{' '}
                  <span className="ml-1 text-[9px] text-[#22C55E]">-17%</span>
                </button>
              )}
            </div>
          </motion.div>
        </div>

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
                  className={cn(
                    'mb-6 h-9 w-full rounded-full text-[12px] font-bold transition-all hover:-translate-y-0.5',
                    isPopular
                      ? 'bg-[#22C55E] text-white shadow-lg shadow-[#22C55E]/20 hover:bg-[#22C55E]/90'
                      : 'border border-zinc-200 bg-zinc-50 text-[#0A0A0A] hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-white dark:hover:bg-zinc-800'
                  )}
                >
                  Get Started
                </Button>

                <div className="flex-1 space-y-3">
                  <p className="text-[9px] font-black tracking-widest text-[#0A0A0A] uppercase opacity-40 dark:text-white">
                    Includes
                  </p>
                  <ul className="space-y-1.5">
                    {features.map(f => {
                      const hasFeature = plan.features[f.key] ?? true
                      let displayValue = hasFeature?.toString()
                      let isCheck = hasFeature === true

                      if (typeof hasFeature === 'number') {
                        if (hasFeature === -1) displayValue = 'Unlimited'
                        else displayValue = `${hasFeature}`
                        isCheck = hasFeature > 0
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
                              hasFeature > 0 && (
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
      </div>
    </section>
  )
}
