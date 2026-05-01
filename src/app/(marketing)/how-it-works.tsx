'use client'

import { motion } from 'framer-motion'
import { ChefHat, Smartphone, Utensils, Zap } from 'lucide-react'
import Image from 'next/image'
import { siteConfig } from '~/lib/siteConfig'

const stepIcons = {
  Smartphone: Smartphone,
  Utensils: Utensils,
  ChefHat: ChefHat,
  Zap: Zap
}

export function HowItWorks() {
  const { features } = siteConfig

  return (
    <div className="flex flex-col bg-white font-sans antialiased dark:bg-[#0A0A0A]">
      {/* 1. DETAILED FEATURES SECTION */}
      <section className="py-20">
        <div className="container mx-auto max-w-5xl px-6 md:px-12">
          <div className="mb-20 text-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
            >
              <h2 className="text-3xl font-bold tracking-tighter text-[#0A0A0A] md:text-4xl dark:text-white">
                {features.title}{' '}
                <span className="text-[#FF5A26]">{features.highlight}</span>
              </h2>
              <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                {features.description}
              </p>
            </motion.div>
          </div>

          <div className="flex flex-col gap-16 md:gap-24">
            {features.features.map((feature, index) => {
              const isEven = index % 2 === 0
              return (
                <motion.div
                  key={index}
                  initial={{ opacity: 0, y: 30 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: '-100px' }}
                  transition={{
                    duration: 0.8,
                    ease: [0.16, 1, 0.3, 1],
                    delay: 0.1
                  }}
                  className={`flex flex-col items-center gap-10 md:gap-20 ${
                    isEven ? 'md:flex-row' : 'md:flex-row-reverse'
                  }`}
                >
                  {/* Illustration */}
                  <div className="flex w-full flex-1 justify-center">
                    <motion.div
                      initial={{ scale: 0.9, opacity: 0 }}
                      whileInView={{ scale: 1, opacity: 1 }}
                      viewport={{ once: true }}
                      transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
                      className="relative aspect-[4/3] w-full max-w-[340px]"
                    >
                      <Image
                        src={feature.illustration}
                        alt={feature.title}
                        fill
                        className="object-contain"
                      />
                    </motion.div>
                  </div>

                  {/* Text */}
                  <div className="flex-1 space-y-4 text-center md:text-left">
                    <h3 className="text-xl font-bold tracking-tight text-[#0A0A0A] md:text-2xl dark:text-white">
                      {feature.title}
                    </h3>
                    <div className="space-y-3">
                      <p className="text-[15px] leading-relaxed text-[#71717A] md:text-[16px] dark:text-[#A1A1AA]">
                        {feature.description}
                      </p>
                      <ul className="grid grid-cols-2 items-center gap-x-4 gap-y-2 pt-2 md:items-start">
                        {[
                          'Real-time sync',
                          'Easy setup',
                          'Customizable',
                          'Secure'
                        ].map((item, i) => (
                          <motion.li
                            key={i}
                            initial={{ opacity: 0, x: -5 }}
                            whileInView={{ opacity: 1, x: 0 }}
                            viewport={{ once: true }}
                            transition={{ delay: 0.4 + i * 0.1 }}
                            className="flex items-center gap-2 text-[13px] font-medium text-[#71717A] dark:text-[#A1A1AA]"
                          >
                            <div className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FF5A26]/30" />
                            {item}
                          </motion.li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </motion.div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 2. STEPS SECTION */}
      <section className="bg-[#FAFAFA] py-20 dark:bg-zinc-900/10">
        <div className="container mx-auto max-w-5xl px-6 md:px-12">
          <div className="mb-16 text-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <h2 className="text-3xl font-bold tracking-tighter text-[#0A0A0A] dark:text-white">
                How the Grubbitt{' '}
                <span className="text-[#FF5A26]">Experience</span>{' '}
                {features.suffix}
              </h2>
            </motion.div>
          </div>

          <div className="grid gap-10 md:grid-cols-4">
            {features.steps.map((item, i) => {
              const Icon = stepIcons[item.icon as keyof typeof stepIcons]
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                  className="space-y-4 text-center md:text-left"
                >
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-orange-500/10 text-[#FF5A26] md:mx-0">
                    <Icon className="h-6 w-6" />
                  </div>
                  <div className="text-center md:text-left">
                    <h3 className="text-lg font-bold text-[#0A0A0A] dark:text-white">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-[13px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                      {item.description}
                    </p>
                  </div>
                </motion.div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 3. TEAMS SECTION */}
      <section className="py-20">
        <div className="container mx-auto max-w-5xl px-6 md:px-12">
          <div className="mb-16 text-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <h2 className="text-3xl font-bold tracking-tighter text-[#0A0A0A] dark:text-white">
                Built for{' '}
                <span className="text-[#A1A1AA]">Hospitality Teams</span>
              </h2>
            </motion.div>
          </div>

          <div className="grid gap-8 md:grid-cols-3">
            {[
              {
                role: 'Owners & Operators',
                title: 'Clarity across outlets',
                bullets: [
                  'Consolidated dashboard',
                  'Role-based access',
                  'Dine-in & Takeaway'
                ]
              },
              {
                role: 'Managers & Staff',
                title: 'Smoother shifts',
                bullets: [
                  'QR Table Ordering',
                  'Instant KDS Sync',
                  'Automatic Billing'
                ]
              },
              {
                role: 'Cloud Kitchens',
                title: 'Scale without control loss',
                bullets: [
                  'Central Control',
                  'Multi-currency ready',
                  'API-first Foundation'
                ]
              }
            ].map((card, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, scale: 0.95 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="space-y-4 rounded-xl border border-zinc-100 p-8 text-center md:text-left dark:border-zinc-800"
              >
                <span className="text-[10px] font-bold tracking-widest text-[#FF5A26] uppercase">
                  {card.role}
                </span>
                <h3 className="text-lg font-bold text-[#0A0A0A] dark:text-white">
                  {card.title}
                </h3>
                <ul className="inline-block space-y-2 md:block">
                  {card.bullets.map((bullet, idx) => (
                    <li
                      key={idx}
                      className="flex items-center justify-center gap-3 text-[13px] font-medium text-[#71717A] md:justify-start dark:text-[#A1A1AA]"
                    >
                      <div className="h-1 w-1 rounded-full bg-[#FF5A26]/40" />
                      {bullet}
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
