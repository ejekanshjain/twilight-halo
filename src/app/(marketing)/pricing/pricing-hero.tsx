'use client'

import { motion } from 'framer-motion'
import Image from 'next/image'
import { SectionHeader } from '~/components/ui/section-header'
import { siteConfig } from '~/lib/siteConfig'

export function PricingHero() {
  const { hero } = siteConfig.pricing

  return (
    <div className="relative overflow-hidden bg-white pt-24 pb-12 dark:bg-[#0A0A0A]">
      {/* Background Glows */}
      <div className="absolute top-0 right-0 -z-10 h-100 w-100 rounded-full bg-[#FF5A26]/5 blur-[120px]" />
      <div className="absolute bottom-0 left-0 -z-10 h-100 w-100 rounded-full bg-[#22C55E]/5 blur-[120px]" />

      <div className="relative z-10 container mx-auto px-6 md:px-12">
        <div className="grid items-center gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          {/* Left Side: Text */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.8 }}
          >
            <SectionHeader
              title={hero.title as any}
              description={hero.description}
              alignment="left"
              accentColor="orange"
              className="mb-8"
              titleClassName="text-[40px] md:text-[56px] leading-tight"
            />

            <div className="flex flex-wrap gap-4 pt-4">
              {hero.badges.map((badge, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2 rounded-full border border-zinc-100 bg-zinc-50 px-4 py-2 dark:border-zinc-800 dark:bg-zinc-900"
                >
                  <div
                    className={`h-2 w-2 rounded-full ${badge.color === 'green' ? 'bg-[#22C55E]' : 'bg-[#FF5A26]'}`}
                  />
                  <span className="text-[11px] font-bold tracking-wider text-[#71717A] uppercase">
                    {badge.text}
                  </span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Right Side: Illustration */}
          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 1.2 }}
            className="relative flex justify-center lg:justify-end"
          >
            <div
              className="relative aspect-4/3 w-full max-w-[1000px] overflow-hidden rounded-[2.5rem] bg-zinc-50/50 p-2 backdrop-blur-sm dark:bg-zinc-900/50"
              style={{
                maskImage:
                  'radial-gradient(circle at center, black 80%, transparent 100%)',
                WebkitMaskImage:
                  'radial-gradient(circle at center, black 80%, transparent 100%)'
              }}
            >
              <Image
                src={hero.illustration}
                alt={`${siteConfig.name} Pricing Hero`}
                fill
                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 1000px"
                className="object-contain transition-all duration-700 dark:hidden"
                priority
              />
              <Image
                src={hero.illustrationDark}
                alt={`${siteConfig.name} Pricing Hero Dark`}
                fill
                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 1000px"
                className="hidden object-contain transition-all duration-700 dark:block"
                priority
              />
            </div>

            {/* Floating Elements for extra flair */}
            <div className="absolute -top-4 -right-4 h-24 w-24 rounded-2xl bg-[#FF5A26]/10 blur-2xl" />
            <div className="absolute -bottom-4 -left-4 h-24 w-24 rounded-2xl bg-[#22C55E]/10 blur-2xl" />
          </motion.div>
        </div>
      </div>
    </div>
  )
}
