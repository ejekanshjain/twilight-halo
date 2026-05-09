'use client'

import { motion } from 'framer-motion'
import { Layout, QrCode, Rocket, Sparkles, Zap } from 'lucide-react'
import Image from 'next/image'
import { SectionHeader } from '~/components/ui/section-header'
import { cn } from '~/lib/cn'
import { siteConfig } from '~/lib/siteConfig'

const stepIcons = {
  UserPlus: Rocket,
  Layout: Sparkles,
  QrCode: QrCode,
  ChefHat: Zap
}

export function HowItWorks() {
  const { howItWorks } = siteConfig

  return (
    <div
      id="how-it-works"
      className="flex flex-col bg-white font-sans antialiased dark:bg-[#0A0A0A]"
    >
      {/* 1. STEPS SECTION */}
      <section className="relative overflow-hidden py-16 lg:py-20">
        {/* Subtle Brand Energy Background */}
        <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" />

        <div className="container mx-auto max-w-6xl px-6 md:px-12">
          <SectionHeader
            title={[
              { text: 'From', type: 'accent' },
              { text: 'Zero', type: 'highlight' },
              { text: 'to' },
              { text: 'Live', type: 'muted-italic', br: true },
              { text: 'in minutes.' }
            ]}
            description={howItWorks.description}
            accentColor="orange"
          />

          <div className="relative mt-8">
            <div className="grid gap-12 md:grid-cols-4 md:gap-4">
              {howItWorks.steps.map((item, i) => {
                const Icon =
                  stepIcons[item.icon as keyof typeof stepIcons] || Layout
                const isDown = i % 2 !== 0

                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{
                      delay: i * 0.1,
                      duration: 0.8,
                      ease: [0.16, 1, 0.3, 1]
                    }}
                    className={`group relative flex flex-col items-center text-center ${isDown ? 'md:mt-16' : ''}`}
                  >
                    {/* Background Subtle Number */}
                    <span className="pointer-events-none absolute -top-10 left-1/2 -z-10 -translate-x-1/2 text-[120px] font-black text-[#FF5A26]/3 transition-all duration-700 select-none group-hover:-translate-y-4 group-hover:text-[#FF5A26]/8">
                      0{i + 1}
                    </span>

                    <div className="relative mb-6">
                      <div className="relative flex h-16 w-16 items-center justify-center rounded-full border border-zinc-100 bg-white transition-all duration-500 group-hover:scale-105 group-hover:border-[#FF5A26] dark:border-zinc-800 dark:bg-zinc-900">
                        {/* Interactive Inner Ring */}
                        <div className="absolute inset-[-4px] rounded-full border border-[#FF5A26]/0 transition-all duration-500 group-hover:inset-[-8px] group-hover:border-[#FF5A26]/20 group-hover:opacity-0" />
                        <Icon className="h-7 w-7 text-[#FF5A26] transition-transform duration-500 group-hover:rotate-12" />
                      </div>
                    </div>

                    {/* Minimalist Text - Hospitality Consistent Style */}
                    <div className="max-w-[170px] space-y-2">
                      <h3 className="text-[18px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                        {item.title}
                      </h3>
                      <p className="text-[13px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                        {item.description}
                      </p>
                    </div>

                    {/* Unique Segmented Connectors (Desktop Only) */}
                    {i < howItWorks.steps.length - 1 && (
                      <div
                        className={cn(
                          'pointer-events-none absolute z-10 hidden w-40 md:block',
                          isDown ? '-top-8 h-40' : 'top-4 h-28',
                          'right-[-45%] translate-x-0'
                        )}
                      >
                        <svg
                          width="100%"
                          height="100%"
                          viewBox="0 0 120 100"
                          fill="none"
                          className="overflow-visible"
                        >
                          {i === 0 && (
                            <g>
                              <path
                                d="M0,20 C30,20 40,60 20,80 C0,100 10,60 40,50 C70,40 80,90 110,90"
                                stroke="url(#orangeGradient)"
                                strokeWidth="2"
                                strokeDasharray="4 6"
                                strokeLinecap="round"
                                className="opacity-30 transition-opacity duration-500 group-hover:opacity-60"
                              />
                              <defs>
                                <linearGradient
                                  id="orangeGradient"
                                  x1="0"
                                  y1="0"
                                  x2="1"
                                  y2="0"
                                >
                                  <stop offset="0%" stopColor="#FF5A26" />
                                  <stop offset="100%" stopColor="#FF9D00" />
                                </linearGradient>
                              </defs>
                              <path
                                d="M110,90 L102,86 L105,93 Z"
                                fill="#FF5A26"
                                transform="rotate(10, 110, 90)"
                              />
                            </g>
                          )}
                          {i === 1 && (
                            <g>
                              <path
                                d="M0,90 C20,90 40,50 20,30 C0,10 30,15 60,15 C90,15 100,0 110,5"
                                stroke="#FF5A26"
                                strokeWidth="1.5"
                                strokeDasharray="4 6"
                                strokeLinecap="round"
                                className="opacity-40"
                              />
                              <path
                                d="M110,5 L102,1 L105,9 Z"
                                fill="#FF5A26"
                                transform="rotate(-15, 110, 5)"
                              />
                            </g>
                          )}
                          {i === 2 && (
                            <g>
                              <path
                                d="M0,20 C30,20 40,80 20,80 C0,80 10,40 60,60 C110,80 100,60 110,85"
                                stroke="#FF5A26"
                                strokeWidth="1.5"
                                strokeDasharray="4 6"
                                strokeLinecap="round"
                                className="opacity-40"
                              />
                              <path
                                d="M110,85 L102,81 L105,88 Z"
                                fill="#FF5A26"
                                transform="rotate(5, 110, 85)"
                              />
                            </g>
                          )}
                        </svg>
                      </div>
                    )}
                  </motion.div>
                )
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 2. REFINED TEAMS SECTION - Split Showcase */}
      <section className="overflow-hidden border-t border-zinc-50 py-12 lg:py-16 dark:border-zinc-900/50">
        <div className="container mx-auto max-w-6xl px-6 md:px-12">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1fr_1.1fr]">
            {/* Left Side: Content & Vertical Cards */}
            <div className="flex flex-col">
              <SectionHeader
                title={[
                  { text: 'Built for', br: true },
                  { text: 'Hospitality', type: 'accent' },
                  { text: 'Teams.', type: 'muted' }
                ]}
                alignment="left"
                accentColor="green"
                className="mb-8"
              />

              <div className="space-y-3">
                {siteConfig.teams.cards.map((card, i) => (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 15 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.1 }}
                    className="group relative flex items-start gap-6 rounded-[2rem] p-4 transition-all duration-500"
                  >
                    <div className="relative flex shrink-0 flex-col items-center pt-1">
                      <span className="text-[20px] leading-none font-black text-[#22C55E] transition-transform duration-500 group-hover:scale-110 group-hover:-rotate-6">
                        {i + 1}
                      </span>
                      <div className="mt-1.5 h-0.5 w-4 rounded-full bg-linear-to-r from-[#22C55E] to-transparent transition-all duration-700 group-hover:w-full" />
                    </div>
                    <div>
                      <h3 className="mb-0.5 text-[16px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                        {card.title}
                      </h3>
                      <p className="text-[13px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                        {card.description}
                      </p>
                    </div>
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Right Side: Large 3D Showcase Image - Compact */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9, rotate: 1 }}
              whileInView={{ opacity: 1, scale: 1, rotate: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
              className="relative flex justify-center lg:justify-end"
            >
              {/* Soft Background Glows */}
              <div className="absolute inset-0 -z-10 scale-100 rounded-full bg-[#FF5A26]/5 blur-[80px]" />
              <div className="absolute inset-0 -z-10 translate-y-10 scale-90 rounded-full bg-[#22C55E]/5 blur-[60px]" />

              <div className="relative aspect-square w-full max-w-[450px] overflow-hidden rounded-[2.5rem]">
                <Image
                  src="/hospitality-section.png"
                  alt="Digital Kitchen Workflow"
                  width={600}
                  height={600}
                  className="h-full w-full object-contain"
                />
              </div>
            </motion.div>
          </div>
        </div>
      </section>
    </div>
  )
}
