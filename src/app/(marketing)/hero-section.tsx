'use client'

import { ChefHat, QrCode } from 'lucide-react'
import { motion } from 'motion/react'
import Image from 'next/image'
import Link from 'next/link'
import { siteConfig } from '~/lib/siteConfig'
import { marketingDelay, marketingDuration, marketingReveal } from './motion'
import { PhoneNotch } from './phone-notch'

export function HeroSection() {
  const { hero } = siteConfig.marketing
  const taglineParts = siteConfig.tagline.split('.')
  const titleParts = siteConfig.hero.title.split(' ')

  return (
    <section className="bg-background relative overflow-hidden pt-6 pb-10 lg:flex lg:h-[calc(100vh-var(--marketing-header-height))] lg:min-h-162.5 lg:items-center lg:pt-0">
      <div
        className="bg-primary/5 absolute -top-1/10 -right-1/10 -z-10 h-100 w-100 rounded-full blur-[100px]"
        aria-hidden="true"
      />

      <div className="relative z-10 container mx-auto flex h-full max-w-6xl flex-col px-4 py-6 md:px-8 lg:py-10">
        <div className="grid flex-1 grid-cols-1 items-center gap-8 pt-12 lg:grid-cols-2 lg:gap-0">
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={marketingReveal()}
            className="z-10 flex flex-col items-start text-left lg:pr-4"
          >
            <h1 className="text-foreground text-[2.4rem] leading-[1.1] font-bold tracking-tighter text-balance md:text-[3rem] lg:text-[3.5rem]">
              <span className="text-primary">{taglineParts[0]}.</span>{' '}
              <span>{taglineParts[1]?.trim()}.</span>{' '}
              <span className="text-primary">{taglineParts[2]?.trim()}</span>
              <br />
              <span className="text-muted-foreground relative inline-block font-light">
                {titleParts.slice(0, 3).join(' ')}
                <span className="absolute -top-3 -right-11" aria-hidden="true">
                  <svg
                    width="36"
                    height="36"
                    viewBox="0 0 48 48"
                    fill="none"
                    className="text-primary h-9 w-9 drop-shadow-md"
                  >
                    <path
                      d="M30 14L36 8M34 22H42M38 30L44 36"
                      stroke="currentColor"
                      strokeWidth="5.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </span>{' '}
              <br />
              {titleParts.slice(3, 5).join(' ')}{' '}
              <span className="text-success relative inline-block">
                {titleParts.slice(5).join(' ')}
                <span
                  className="from-success mt-1 block h-1 w-20 rounded-full bg-linear-to-r to-transparent"
                  aria-hidden="true"
                />
              </span>
            </h1>

            <p className="text-muted-foreground mt-5 max-w-sm text-[15px] leading-relaxed font-medium text-pretty">
              {hero.description}
            </p>

            <div className="mt-8 flex w-full flex-col gap-4 sm:w-auto sm:flex-row">
              <Link
                href="/login"
                className="bg-primary text-primary-foreground shadow-primary/20 focus-visible:ring-ring/50 inline-flex h-[3.2rem] items-center justify-center rounded-full px-8 text-[14px] font-bold shadow-lg transition-[background-color,box-shadow,translate] hover:-translate-y-1 focus-visible:ring-3 focus-visible:outline-none"
              >
                {siteConfig.hero.cta.primary}
              </Link>
              <Link
                href="/#product-demo"
                className="border-success text-success hover:bg-success/5 focus-visible:ring-ring/50 inline-flex h-[3.2rem] items-center justify-center rounded-full border-2 bg-transparent px-8 text-[14px] font-bold transition-[background-color,translate] hover:-translate-y-1 focus-visible:ring-3 focus-visible:outline-none"
              >
                {siteConfig.hero.cta.secondary}
              </Link>
            </div>

            <ul className="mt-14 flex w-full flex-col gap-8 sm:flex-row sm:gap-14">
              <li className="group flex items-center gap-4">
                <div className="bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-[background-color,color,scale] duration-300 group-hover:scale-110">
                  <QrCode className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-foreground text-[15px] font-bold tracking-tight">
                    {hero.benefits.qr.title}
                  </p>
                  <p className="text-muted-foreground mt-0.5 text-[13px] font-medium">
                    {hero.benefits.qr.description}
                  </p>
                </div>
              </li>

              <li className="group flex items-center gap-4">
                <div className="bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl transition-[background-color,color,scale] duration-300 group-hover:scale-110">
                  <ChefHat className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-foreground text-[15px] font-bold tracking-tight">
                    {hero.benefits.orders.title}
                  </p>
                  <p className="text-muted-foreground mt-0.5 text-[13px] font-medium">
                    {hero.benefits.orders.description}
                  </p>
                </div>
              </li>
            </ul>
          </motion.div>

          <div className="relative flex items-center justify-center lg:justify-start lg:pl-12">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={marketingReveal(
                marketingDelay.stagger * 2,
                marketingDuration.slow
              )}
              className="pointer-events-none absolute top-1/2 -right-3/20 z-0 hidden h-130 w-130 -translate-y-1/2 lg:-right-1/4 lg:block"
              aria-hidden="true"
              style={{
                maskImage:
                  'radial-gradient(circle at center, black 45%, transparent 85%)',
                WebkitMaskImage:
                  'radial-gradient(circle at center, black 45%, transparent 85%)'
              }}
            >
              <Image
                src={siteConfig.hero.heroPlatter}
                alt=""
                fill
                sizes="520px"
                className="object-contain mix-blend-multiply drop-shadow-xl dark:hidden"
              />
              <Image
                src={siteConfig.hero.heroPlatterDark}
                alt=""
                fill
                sizes="520px"
                className="hidden object-contain drop-shadow-2xl dark:block"
              />
            </motion.div>

            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={marketingReveal(marketingDelay.stagger)}
              className="border-border bg-card shadow-foreground/20 relative z-10 h-120 w-58.75 shrink-0 rounded-[3.2rem] border-2 p-2 shadow-2xl md:h-135 md:w-66.25 md:p-2.5 lg:ml-0"
            >
              <div className="bg-background relative h-full w-full overflow-hidden rounded-[2.4rem] md:rounded-[2.2rem]">
                <Image
                  src={siteConfig.hero.heroScreen}
                  alt={hero.screenAlt}
                  fill
                  sizes="(min-width: 768px) 265px, 235px"
                  className="object-cover object-top dark:hidden"
                  priority
                />
                <Image
                  src={siteConfig.hero.heroScreenDark}
                  alt={hero.screenAlt}
                  fill
                  sizes="(min-width: 768px) 265px, 235px"
                  className="hidden object-cover object-top dark:block"
                  priority
                />
                <div
                  className="bg-foreground/30 absolute bottom-1.5 left-1/2 z-30 h-1 w-24 -translate-x-1/2 rounded-full"
                  aria-hidden="true"
                />
              </div>

              <div aria-hidden="true">
                <PhoneNotch />
                <div className="bg-muted-foreground absolute top-22.5 -left-0.75 h-7.5 w-0.5 rounded-l-sm" />
                <div className="bg-muted-foreground absolute top-35 -left-0.75 h-13.75 w-0.5 rounded-l-sm" />
                <div className="bg-muted-foreground absolute top-51.25 -left-0.75 h-13.75 w-0.5 rounded-l-sm" />
                <div className="bg-muted-foreground absolute top-40 -right-0.75 h-20 w-0.5 rounded-r-sm" />
              </div>
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  )
}
