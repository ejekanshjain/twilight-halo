'use client'

import { Layout, QrCode, Rocket, Sparkles, Zap } from 'lucide-react'
import { motion, useInView } from 'motion/react'
import Image from 'next/image'
import { useRef } from 'react'
import { cn } from '~/lib/cn'
import { siteConfig } from '~/lib/siteConfig'
import {
  marketingDelay,
  marketingDuration,
  marketingInView,
  marketingReveal
} from './motion'
import { SectionHeader } from './section-header'

const stepIcons = {
  UserPlus: Rocket,
  Layout: Sparkles,
  QrCode: QrCode,
  ChefHat: Zap
}

export function HowItWorks() {
  const { howItWorks } = siteConfig
  const copy = siteConfig.marketing.howItWorks
  const stepsRef = useRef<HTMLElement>(null)
  const teamsRef = useRef<HTMLElement>(null)
  const stepsInView = useInView(stepsRef, marketingInView)
  const teamsInView = useInView(teamsRef, marketingInView)

  return (
    <div
      id="how-it-works"
      className="bg-background scroll-mt-(--marketing-header-height) overflow-x-hidden"
    >
      <section ref={stepsRef} className="relative py-16 lg:py-20">
        <div className="container mx-auto max-w-6xl px-6 md:px-12">
          <SectionHeader
            title={[
              { text: copy.title.from, type: 'accent' },
              { text: copy.title.zero, type: 'highlight' },
              { text: copy.title.to },
              { text: copy.title.live, type: 'muted-italic', br: true },
              { text: copy.title.duration }
            ]}
            description={howItWorks.description}
            accentColor="orange"
          />

          <ol className="relative mt-8 grid gap-12 md:grid-cols-4 md:gap-4">
            {howItWorks.steps.map((item, i) => {
              const Icon =
                stepIcons[item.icon as keyof typeof stepIcons] || Layout
              const isDown = i % 2 !== 0

              return (
                <li
                  key={item.title}
                  className={cn(
                    'group relative flex flex-col items-center text-center',
                    isDown && 'md:mt-16'
                  )}
                >
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={
                      stepsInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }
                    }
                    transition={marketingReveal(i * marketingDelay.stagger)}
                    className="relative flex flex-col items-center"
                  >
                    <span
                      className="text-primary/3 group-hover:text-primary/8 pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 text-[120px] font-black transition-[translate,color] duration-700 select-none group-hover:-translate-y-4"
                      aria-hidden="true"
                    >
                      0{i + 1}
                    </span>

                    <div className="relative z-10 mb-6">
                      <div className="border-border bg-background group-hover:border-primary dark:bg-card relative flex h-16 w-16 items-center justify-center rounded-full border transition-[background-color,border-color,scale] duration-500 group-hover:scale-105">
                        <div
                          className="border-primary/0 group-hover:border-primary/20 absolute -inset-1 rounded-full border transition-[border-color,inset,opacity] duration-500 group-hover:-inset-2 group-hover:opacity-0"
                          aria-hidden="true"
                        />
                        <Icon
                          className="text-primary h-7 w-7 transition-transform duration-500 group-hover:rotate-12"
                          aria-hidden="true"
                        />
                      </div>
                    </div>

                    <div className="relative z-10 max-w-42.5 space-y-2">
                      <h3 className="text-foreground text-[18px] font-bold tracking-tight">
                        {item.title}
                      </h3>
                      <p className="text-muted-foreground text-[13px] leading-relaxed font-medium">
                        {item.description}
                      </p>
                    </div>

                    {i < howItWorks.steps.length - 1 && (
                      <div
                        className={cn(
                          'pointer-events-none absolute z-10 hidden w-40 md:block',
                          isDown ? '-top-8 h-40' : 'top-4 h-28',
                          '-right-9/20 translate-x-0'
                        )}
                        aria-hidden="true"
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
                                  <stop offset="0%" stopColor="currentColor" />
                                  <stop
                                    offset="100%"
                                    stopColor="currentColor"
                                  />
                                </linearGradient>
                              </defs>
                              <path
                                d="M110,90 L102,86 L105,93 Z"
                                fill="currentColor"
                                transform="rotate(10, 110, 90)"
                              />
                            </g>
                          )}
                          {i === 1 && (
                            <g>
                              <path
                                d="M0,90 C20,90 40,50 20,30 C0,10 30,15 60,15 C90,15 100,0 110,5"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeDasharray="4 6"
                                strokeLinecap="round"
                                className="opacity-40"
                              />
                              <path
                                d="M110,5 L102,1 L105,9 Z"
                                fill="currentColor"
                                transform="rotate(-15, 110, 5)"
                              />
                            </g>
                          )}
                          {i === 2 && (
                            <g>
                              <path
                                d="M0,20 C30,20 40,80 20,80 C0,80 10,40 60,60 C110,80 100,60 110,85"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                strokeDasharray="4 6"
                                strokeLinecap="round"
                                className="opacity-40"
                              />
                              <path
                                d="M110,85 L102,81 L105,88 Z"
                                fill="currentColor"
                                transform="rotate(5, 110, 85)"
                              />
                            </g>
                          )}
                        </svg>
                      </div>
                    )}
                  </motion.div>
                </li>
              )
            })}
          </ol>
        </div>
      </section>

      <section
        ref={teamsRef}
        className="border-border/50 overflow-hidden border-t py-12 lg:py-16"
      >
        <div className="container mx-auto max-w-6xl px-6 md:px-12">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1fr_1.1fr]">
            <div className="flex flex-col">
              <SectionHeader
                title={[
                  { text: copy.teamsTitle.lead, br: true },
                  { text: copy.teamsTitle.accent, type: 'accent' },
                  { text: copy.teamsTitle.suffix, type: 'muted' }
                ]}
                alignment="left"
                accentColor="green"
                className="mb-8"
              />

              <ol className="space-y-3">
                {siteConfig.teams.cards.map((card, i) => (
                  <motion.li
                    key={card.title}
                    initial={{ opacity: 0, y: 15 }}
                    animate={
                      teamsInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 15 }
                    }
                    transition={marketingReveal(i * marketingDelay.stagger)}
                    className="relative flex items-start gap-6 rounded-[2rem] p-4"
                  >
                    <div
                      className="relative flex shrink-0 flex-col items-center pt-1"
                      aria-hidden="true"
                    >
                      <span className="text-success text-[20px] leading-none font-black">
                        {i + 1}
                      </span>
                      <div className="from-success mt-1.5 h-0.5 w-4 rounded-full bg-linear-to-r to-transparent" />
                    </div>
                    <div>
                      <h3 className="text-foreground mb-0.5 text-[16px] font-bold tracking-tight">
                        {card.title}
                      </h3>
                      <p className="text-muted-foreground text-[13px] leading-relaxed font-medium">
                        {card.description}
                      </p>
                    </div>
                  </motion.li>
                ))}
              </ol>
            </div>

            <motion.div
              initial={{ opacity: 0, scale: 0.9, rotate: 1 }}
              animate={
                teamsInView
                  ? { opacity: 1, scale: 1, rotate: 0 }
                  : { opacity: 0, scale: 0.9, rotate: 1 }
              }
              transition={marketingReveal(0, marketingDuration.slow)}
              className="relative flex justify-center lg:justify-end"
            >
              <div
                className="bg-primary/5 absolute inset-0 -z-10 scale-100 rounded-full blur-[80px]"
                aria-hidden="true"
              />
              <div
                className="bg-success/5 absolute inset-0 -z-10 translate-y-10 scale-90 rounded-full blur-[60px]"
                aria-hidden="true"
              />

              <div className="relative aspect-square w-full max-w-112.5 overflow-hidden rounded-[2.5rem]">
                <Image
                  src="/hospitality-section-light.png"
                  alt={copy.illustrationAlt}
                  width={600}
                  height={600}
                  className="h-full w-full object-contain dark:hidden"
                />
                <Image
                  src="/hospitality-section-dark.png"
                  alt={copy.illustrationAlt}
                  width={600}
                  height={600}
                  className="hidden h-full w-full object-contain dark:block"
                />
              </div>
            </motion.div>
          </div>
        </div>
      </section>
    </div>
  )
}
