'use client'

import { motion } from 'framer-motion'
import { Check, X, Zap, Star, Shield } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { usePricingSelector } from '~/hooks/use-pricing-selector'
import { cn } from '~/lib/cn'
import { features } from '~/lib/features'
import { formatCurrency } from '~/lib/format-currency'
import { type PublicPlan } from '~/lib/public-pricing'
import { getFeatureLabel } from '~/lib/public-pricing-client'

export function PricingSection({ plans }: { plans: PublicPlan[] }) {
  const {
    cycle,
    setCycle,
    availableCycles,
    getPlanPrice
  } = usePricingSelector(plans)

  return (
    <section className="relative overflow-hidden bg-white py-12 dark:bg-[#0A0A0A]" id="pricing">
      {/* Ambient background glows */}
      <div className="absolute top-1/4 -left-20 -z-10 h-[300px] w-[300px] rounded-full bg-[#FF5A26]/5 blur-[80px]" />
      <div className="absolute bottom-1/4 -right-20 -z-10 h-[300px] w-[300px] rounded-full bg-[#22C55E]/5 blur-[80px]" />

      <div className="container relative z-10 mx-auto px-6 md:px-12">
        {/* Section Header */}
        <div className="mx-auto mb-6 max-w-2xl text-center flex flex-col items-center">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            <h2 className="text-[2rem] leading-[1.1] font-bold tracking-tighter text-[#0A0A0A] md:text-[2.8rem] dark:text-white">
              Simple. <span className="text-[#22C55E]">Transparent.</span> <br className="hidden sm:block" />
              <span className="text-[#A1A1AA] font-light">Built for Growth.</span>
            </h2>
          </motion.div>
          <div className="mt-4 h-1 w-16 bg-gradient-to-r from-[#22C55E] to-transparent rounded-full" />

          {/* Pricing Selectors */}
          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1, duration: 0.5 }}
            className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:justify-center"
          >
            <div className="relative flex items-center p-1 bg-[#FAFAFA] dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl">
              {availableCycles.includes('monthly') && (
                <button
                  onClick={() => setCycle('monthly')}
                  className={cn(
                    "relative z-10 px-5 py-1.5 text-[11px] font-bold transition-all rounded-lg",
                    cycle === 'monthly' ? "bg-white dark:bg-zinc-800 text-[#0A0A0A] dark:text-white shadow-sm" : "text-[#71717A]"
                  )}
                >
                  Monthly
                </button>
              )}
              {availableCycles.includes('annual') && (
                <button
                  onClick={() => setCycle('annual')}
                  className={cn(
                    "relative z-10 px-5 py-1.5 text-[11px] font-bold transition-all rounded-lg",
                    cycle === 'annual' ? "bg-white dark:bg-zinc-800 text-[#0A0A0A] dark:text-white shadow-sm" : "text-[#71717A]"
                  )}
                >
                  Annual <span className="ml-1 text-[9px] text-[#22C55E]">-17%</span>
                </button>
              )}
            </div>
          </motion.div>
        </div>

        {/* Pricing Cards Grid */}
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 xl:gap-8">
          {plans.map((plan, index) => {
            const price = getPlanPrice(plan)
            const isPopular = plan.popular

            return (
              <motion.div
                key={plan.id}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.1, duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                className={cn(
                  "relative flex flex-col p-5 rounded-[2rem] border transition-all duration-500",
                  isPopular 
                    ? "border-[#22C55E]/30 bg-white dark:bg-zinc-900/50 shadow-[0_20px_40px_-10px_rgba(34,197,94,0.1)] scale-105 z-20" 
                    : "border-zinc-100 dark:border-zinc-800 bg-white dark:bg-[#0A0A0A] hover:border-zinc-200 dark:hover:border-zinc-700 hover:shadow-lg"
                )}
              >
                {isPopular && (
                  <div className="absolute -top-3 left-1/2 -translate-x-1/2 bg-[#22C55E] text-white px-3 py-0.5 rounded-full text-[8px] font-black tracking-widest uppercase shadow-lg shadow-[#22C55E]/30">
                    Most Popular
                  </div>
                )}

                <div className="mb-4">
                  <div className="flex items-center gap-2 mb-1">
                    {index === 0 && <Zap className="h-3.5 w-3.5 text-[#FF5A26]" />}
                    {index === 1 && <Star className="h-3.5 w-3.5 text-[#22C55E]" />}
                    {index === 2 && <Shield className="h-3.5 w-3.5 text-[#FF5A26]" />}
                    <h3 className="text-lg font-bold tracking-tight text-[#0A0A0A] dark:text-white">{plan.name}</h3>
                  </div>
                  {plan.description && (
                    <p className="text-[12px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                      {plan.description}
                    </p>
                  )}
                </div>

                <div className="mb-4">
                  <div className="flex items-baseline gap-1">
                    {price && price.displayAmount !== '0' && price.displayAmount !== '0.00' ? (
                      <>
                        <span className="text-[32px] font-bold tracking-tighter text-[#0A0A0A] dark:text-white">
                          {formatCurrency(price.currencyCode, price.displayAmount)}
                        </span>
                        <span className="text-[13px] font-bold text-[#71717A]">
                          /{cycle === 'monthly' ? 'mo' : 'yr'}
                        </span>
                      </>
                    ) : (
                      <span className="text-[32px] font-bold tracking-tighter text-[#0A0A0A] dark:text-white">Custom</span>
                    )}
                  </div>
                </div>

                <Button
                  className={cn(
                    "w-full h-9 rounded-full text-[12px] font-bold transition-all hover:-translate-y-0.5 mb-6",
                    isPopular 
                      ? "bg-[#22C55E] text-white hover:bg-[#22C55E]/90 shadow-lg shadow-[#22C55E]/20" 
                      : "bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-[#0A0A0A] dark:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800"
                  )}
                >
                  Get Started
                </Button>

                <div className="flex-1 space-y-3">
                  <p className="text-[9px] font-black tracking-widest uppercase text-[#0A0A0A] dark:text-white opacity-40">Includes</p>
                  <ul className="space-y-1.5">
                    {features.map(f => {
                      const hasFeature = plan.features[f.key]
                      let displayValue = hasFeature?.toString()
                      let isCheck = hasFeature === true

                      if (typeof hasFeature === 'number') {
                        if (hasFeature === -1) displayValue = 'Unlimited'
                        else displayValue = `${hasFeature}`
                        isCheck = hasFeature > 0
                      }

                      return (
                        <li key={f.key} className="flex items-start gap-2.5">
                          <div className={cn(
                            "mt-0.5 flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full transition-colors",
                            isCheck ? "bg-[#22C55E]/10 text-[#22C55E]" : "bg-zinc-100 dark:bg-zinc-800 text-zinc-400 opacity-50"
                          )}>
                            {isCheck ? <Check className="h-2 w-2 stroke-[3]" /> : <X className="h-2 w-2" />}
                          </div>
                          <div className="flex flex-col">
                            <span className={cn(
                              "text-[12px] font-medium transition-colors",
                              isCheck ? "text-[#0A0A0A] dark:text-white" : "text-[#71717A] line-through opacity-50"
                            )}>
                              {getFeatureLabel(f.key)}
                            </span>
                            {typeof hasFeature === 'number' && hasFeature > 0 && (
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
