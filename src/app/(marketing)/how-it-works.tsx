'use client'

import { motion } from 'framer-motion'
import { Layout, QrCode, Rocket, Sparkles, Zap } from 'lucide-react'
import Image from 'next/image'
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
    <div className="flex flex-col bg-white font-sans antialiased dark:bg-[#0A0A0A]">
      {/* 1. STEPS SECTION */}
      <section className="relative overflow-hidden py-16 lg:py-20">
        {/* Subtle Brand Energy Background */}
        <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden">
          {/* Orange Glow */}
          <motion.div
            animate={{
              scale: [1, 1.2, 1],
              x: [0, 30, 0],
              y: [0, -20, 0]
            }}
            transition={{ duration: 10, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -top-20 -left-20 h-[500px] w-[500px] rounded-full bg-[#FF5A26]/10 blur-[80px]"
          />
          {/* Green Glow */}
          <motion.div
            animate={{
              scale: [1.2, 1, 1.2],
              x: [0, -40, 0],
              y: [0, 30, 0]
            }}
            transition={{ duration: 12, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -right-20 -bottom-20 h-[600px] w-[600px] rounded-full bg-[#22C55E]/10 blur-[100px]"
          />
        </div>

        <div className="container mx-auto max-w-6xl px-6 md:px-12">
          <div className="relative mb-14 text-center">
            {/* Soft Header Glow */}
            <div className="absolute top-1/2 left-1/2 -z-10 h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF5A26]/10 blur-[80px]" />

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
            >
              <h2 className="text-[2.2rem] leading-tight font-bold tracking-tighter text-[#0A0A0A] md:text-[3.2rem] dark:text-white">
                <span className="text-[#FF5A26]">From</span>{' '}
                <span className="bg-gradient-to-r from-[#FF5A26] to-[#FF9D00] bg-clip-text text-transparent">
                  Zero
                </span>{' '}
                to{' '}
                <span className="font-light text-[#A1A1AA] italic">Live</span>{' '}
                <br className="hidden md:block" /> in minutes.
              </h2>
              <p className="mx-auto mt-6 max-w-2xl text-[14px] leading-relaxed font-medium tracking-tight text-[#71717A] dark:text-[#A1A1AA]">
                {howItWorks.description}
              </p>
            </motion.div>
          </div>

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
                    <span className="pointer-events-none absolute -top-10 left-1/2 -z-10 -translate-x-1/2 text-[120px] font-black text-[#FF5A26]/[0.03] transition-all duration-700 select-none group-hover:-translate-y-4 group-hover:text-[#FF5A26]/[0.08]">
                      0{i + 1}
                    </span>

                    {/* Minimalist Node */}
                    <div className="relative mb-6">
                      <div className="absolute inset-0 scale-0 rounded-full bg-[#FF5A26]/20 opacity-0 blur-[25px] transition-transform duration-700 group-hover:scale-150 group-hover:opacity-100" />
                      <div className="relative flex h-14 w-14 items-center justify-center rounded-full border border-zinc-100 bg-white shadow-[0_8px_30px_rgb(0,0,0,0.04)] transition-all duration-500 group-hover:border-[#FF5A26]/50 group-hover:shadow-[0_12px_40px_rgba(255,90,38,0.15)] dark:border-zinc-800 dark:bg-zinc-900">
                        <Icon className="h-6 w-6 text-[#FF5A26] transition-transform duration-500 group-hover:scale-110 group-hover:rotate-12" />
                      </div>
                    </div>

                    {/* Minimalist Text - Hospitality Consistent Style */}
                    <div className="max-w-[170px] space-y-2">
                      <h3 className="text-[18px] font-bold tracking-tight text-[#0A0A0A] transition-colors group-hover:text-[#FF5A26] dark:text-white">
                        {item.title}
                      </h3>
                      <p className="text-[13px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                        {item.description}
                      </p>
                    </div>

                    {/* Unique Segmented Connectors (Desktop Only) */}
                    {i < howItWorks.steps.length - 1 && (
                      <div className="pointer-events-none absolute top-4 -right-1/4 z-10 hidden h-28 w-32 translate-x-[20%] md:block">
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
                                d="M0,10 C20,10 40,40 20,60 C0,80 10,40 40,30 C70,20 80,70 110,70"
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
                                d="M110,70 L102,66 L105,73 Z"
                                fill="#FF5A26"
                                transform="rotate(10, 110, 70)"
                              />
                            </g>
                          )}
                          {i === 1 && (
                            <g>
                              <path
                                d="M0,80 C20,80 40,40 20,20 C0,0 30,30 60,30 C90,30 100,0 110,10"
                                stroke="#FF5A26"
                                strokeWidth="1.5"
                                strokeDasharray="4 6"
                                strokeLinecap="round"
                                className="opacity-40"
                              />
                              <path
                                d="M110,10 L102,6 L105,14 Z"
                                fill="#FF0000"
                                transform="rotate(-15, 110, 10)"
                              />
                            </g>
                          )}
                          {i === 2 && (
                            <g>
                              <path
                                d="M0,10 C30,10 40,80 20,80 C0,80 10,40 60,60 C110,80 100,60 110,70"
                                stroke="#FF5A26"
                                strokeWidth="1.5"
                                strokeDasharray="4 6"
                                strokeLinecap="round"
                                className="opacity-40"
                              />
                              <path
                                d="M110,70 L102,66 L105,73 Z"
                                fill="#FF0000"
                                transform="rotate(5, 110, 70)"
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
              <motion.div
                initial={{ opacity: 0, x: -20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                className="mb-8"
              >
                <h2 className="text-[1.8rem] leading-[1.05] font-bold tracking-tighter text-[#0A0A0A] md:text-[2.8rem] dark:text-white">
                  Built for <br />
                  <span className="text-[#22C55E]">Hospitality</span>{' '}
                  <span className="font-light text-[#A1A1AA]">Teams.</span>
                </h2>
                <div className="mt-4 h-1 w-16 rounded-full bg-gradient-to-r from-[#22C55E] to-transparent" />
              </motion.div>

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
                      <span className="text-[20px] leading-none font-black text-[#22C55E] transition-transform duration-500 group-hover:scale-110 group-hover:rotate-[-6deg]">
                        {i + 1}
                      </span>
                      <div className="mt-1.5 h-0.5 w-4 rounded-full bg-gradient-to-r from-[#22C55E] to-transparent transition-all duration-700 group-hover:w-full" />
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
