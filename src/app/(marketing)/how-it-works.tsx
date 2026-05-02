'use client'

import { motion } from 'framer-motion'
import { Layout, Rocket, Sparkles, QrCode, Zap } from 'lucide-react'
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
      <section className="relative py-28 overflow-hidden">
        {/* Subtle Background Waves / Glows */}
        <div className="absolute inset-0 -z-10 opacity-30">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-full bg-[radial-gradient(circle_at_center,rgba(255,90,38,0.03)_0,transparent_70%)]" />
        </div>

        <div className="container mx-auto max-w-6xl px-6 md:px-12">
          <div className="mb-32 text-center relative">
            {/* Soft Header Glow */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[300px] h-[300px] bg-[#FF5A26]/5 blur-[80px] -z-10 rounded-full" />

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
            >
              <h2 className="text-[2.2rem] leading-tight font-bold tracking-tighter text-[#0A0A0A] md:text-[3.8rem] dark:text-white">
                From <span className="text-[#FF5A26]">Zero</span> to <span className="italic font-light text-[#A1A1AA]">Live</span> <br className="hidden md:block" /> in minutes.
              </h2>
              <p className="mx-auto mt-8 max-w-2xl text-[14px] font-medium leading-relaxed tracking-tight text-[#71717A] dark:text-[#A1A1AA]">
                {howItWorks.description}
              </p>
            </motion.div>
          </div>

          <div className="relative mt-20">
            <div className="grid gap-20 md:grid-cols-4 md:gap-4">
              {howItWorks.steps.map((item, i) => {
                const Icon = stepIcons[item.icon as keyof typeof stepIcons] || Layout
                const isDown = i % 2 !== 0

                return (
                  <motion.div
                    key={i}
                    initial={{ opacity: 0, y: 20 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true }}
                    transition={{ delay: i * 0.1, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
                    className={`group relative flex flex-col items-center text-center ${isDown ? 'md:mt-32' : ''}`}
                  >
                    {/* Minimalist Node */}
                    <div className="relative mb-6">
                      <div className="absolute inset-0 bg-[#FF5A26]/10 blur-[20px] rounded-full scale-0 group-hover:scale-150 transition-transform duration-700 opacity-0 group-hover:opacity-100" />
                      <div className="relative flex h-14 w-14 items-center justify-center rounded-full bg-white border border-zinc-100 dark:bg-zinc-900 dark:border-zinc-800 shadow-sm transition-all duration-500 group-hover:border-[#FF5A26]/50 group-hover:shadow-md">
                        <Icon className="h-6 w-6 text-[#FF5A26] transition-transform duration-500 group-hover:rotate-12 group-hover:scale-110" />
                      </div>
                    </div>

                    {/* Minimalist Text - Hospitality Consistent Style */}
                    <div className="space-y-2 max-w-[170px]">
                      <h3 className="text-[18px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                        {item.title}
                      </h3>
                      <p className="text-[13px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                        {item.description}
                      </p>
                    </div>

                    {/* Unique Segmented Connectors (Desktop Only) */}
                    {i < howItWorks.steps.length - 1 && (
                      <div className="absolute top-4 -right-1/4 hidden w-32 h-28 z-10 md:block pointer-events-none translate-x-[20%]">
                        <svg width="100%" height="100%" viewBox="0 0 120 100" fill="none" className="overflow-visible">
                          {i === 0 && (
                            <g>
                              <path 
                                d="M0,10 C20,10 40,40 20,60 C0,80 10,40 40,30 C70,20 80,70 110,70" 
                                stroke="#FF5A26" strokeWidth="1.5" strokeDasharray="4 6" strokeLinecap="round" className="opacity-40"
                              />
                              <path d="M110,70 L102,66 L105,73 Z" fill="#FF0000" transform="rotate(10, 110, 70)" />
                            </g>
                          )}
                          {i === 1 && (
                            <g>
                              <path 
                                d="M0,80 C20,80 40,40 20,20 C0,0 30,30 60,30 C90,30 100,0 110,10" 
                                stroke="#FF5A26" strokeWidth="1.5" strokeDasharray="4 6" strokeLinecap="round" className="opacity-40"
                              />
                              <path d="M110,10 L102,6 L105,14 Z" fill="#FF0000" transform="rotate(-15, 110, 10)" />
                            </g>
                          )}
                          {i === 2 && (
                            <g>
                              <path 
                                d="M0,10 C30,10 40,80 20,80 C0,80 10,40 60,60 C110,80 100,60 110,70" 
                                stroke="#FF5A26" strokeWidth="1.5" strokeDasharray="4 6" strokeLinecap="round" className="opacity-40"
                              />
                              <path d="M110,70 L102,66 L105,73 Z" fill="#FF0000" transform="rotate(5, 110, 70)" />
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

      {/* 2. REFINED TEAMS SECTION */}
      <section className="py-24 border-t border-zinc-50 dark:border-zinc-900/50">
        <div className="container mx-auto max-w-5xl px-6 md:px-12">
          <div className="mb-20">
            <motion.div
              initial={{ opacity: 0, x: -20 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="flex flex-col md:flex-row md:items-end justify-between gap-6"
            >
              <div>
                <span className="text-[11px] font-black tracking-[0.2em] text-[#FF5A26] uppercase">Expertly Built</span>
                <h2 className="mt-4 text-[2rem] leading-[1.1] font-bold tracking-tighter text-[#0A0A0A] md:text-[3rem] dark:text-white">
                  Built for <br /> <span className="text-[#A1A1AA]">Hospitality Teams</span>
                </h2>
              </div>
              <p className="max-w-sm text-[14px] font-medium leading-relaxed text-[#71717A] dark:text-[#A1A1AA]">
                {siteConfig.teams.description}
              </p>
            </motion.div>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {siteConfig.teams.cards.map((card, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="group relative flex flex-col overflow-hidden rounded-[2.5rem] bg-[#FAFAFA] p-10 dark:bg-zinc-900/30 transition-all hover:bg-white hover:shadow-xl dark:hover:bg-zinc-900/50"
              >
                <span className="text-[10px] font-black tracking-widest text-[#FF5A26] uppercase opacity-60">
                  {card.role}
                </span>
                <h3 className="mt-4 mb-3 text-[20px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                  {card.title}
                </h3>
                <p className="mb-6 text-[13px] font-medium leading-relaxed text-[#71717A] dark:text-[#A1A1AA]">
                  {card.description}
                </p>
                
                <ul className="mt-auto space-y-2">
                  {card.bullets.map((bullet, idx) => (
                    <li key={idx} className="flex items-start gap-2 text-[12px] font-medium text-[#71717A] dark:text-[#A1A1AA]">
                      <span className="text-[#FF5A26] mt-1">•</span>
                      {bullet}
                    </li>
                  ))}
                </ul>

                <div className="mt-8 h-px w-8 bg-[#FF5A26]/30 transition-all group-hover:w-full" />
              </motion.div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
