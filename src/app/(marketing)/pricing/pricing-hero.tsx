'use client'

import { motion } from 'motion/react'
import Image from 'next/image'
import { siteConfig } from '~/lib/siteConfig'
import { marketingDelay, marketingDuration, marketingReveal } from '../motion'
import { SectionHeader } from '../section-header'

export function PricingHero() {
  const { hero } = siteConfig.pricing
  const copy = siteConfig.marketing.pricing

  return (
    <section className="bg-background relative overflow-hidden pt-6 pb-12">
      <div
        className="bg-primary/5 absolute top-0 right-0 -z-10 h-100 w-100 rounded-full blur-[120px]"
        aria-hidden="true"
      />
      <div
        className="bg-success/5 absolute bottom-0 left-0 -z-10 h-100 w-100 rounded-full blur-[120px]"
        aria-hidden="true"
      />

      <div className="relative z-10 container mx-auto px-6 md:px-12">
        <div className="grid items-center gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={marketingReveal()}
          >
            <SectionHeader
              title={hero.title}
              description={hero.description}
              alignment="left"
              accentColor="orange"
              className="mb-8"
              titleClassName="text-[40px] md:text-[56px] leading-tight"
              headingLevel={1}
            />

            <ul className="flex flex-wrap gap-4 pt-4">
              {hero.badges.map(badge => (
                <li
                  key={badge.text}
                  className="border-border bg-muted/50 dark:bg-card flex items-center gap-2 rounded-full border px-4 py-2"
                >
                  <span
                    className={`h-2 w-2 rounded-full ${badge.color === 'green' ? 'bg-success' : 'bg-primary'}`}
                    aria-hidden="true"
                  />
                  <span className="text-muted-foreground text-[11px] font-bold tracking-wider uppercase">
                    {badge.text}
                  </span>
                </li>
              ))}
            </ul>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={marketingReveal(
              marketingDelay.stagger,
              marketingDuration.slow
            )}
            className="relative flex justify-center lg:justify-end"
          >
            <div
              className="bg-muted/50 dark:bg-card/50 relative aspect-4/3 w-full max-w-250 overflow-hidden rounded-[2.5rem] p-2 backdrop-blur-sm"
              style={{
                maskImage:
                  'radial-gradient(circle at center, black 80%, transparent 100%)',
                WebkitMaskImage:
                  'radial-gradient(circle at center, black 80%, transparent 100%)'
              }}
            >
              <Image
                src={hero.illustration}
                alt={copy.heroAlt}
                fill
                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 1000px"
                className="object-contain dark:hidden"
                priority
              />
              <Image
                src={hero.illustrationDark}
                alt={copy.heroDarkAlt}
                fill
                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 1000px"
                className="hidden object-contain dark:block"
                priority
              />
            </div>

            <div
              className="bg-primary/10 absolute -top-4 -right-4 h-24 w-24 rounded-2xl blur-2xl"
              aria-hidden="true"
            />
            <div
              className="bg-success/10 absolute -bottom-4 -left-4 h-24 w-24 rounded-2xl blur-2xl"
              aria-hidden="true"
            />
          </motion.div>
        </div>
      </div>
    </section>
  )
}
