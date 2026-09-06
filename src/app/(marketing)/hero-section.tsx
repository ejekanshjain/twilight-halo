'use client'

import { ChefHat, QrCode } from 'lucide-react'
import { motion } from 'motion/react'
import Image from 'next/image'
import Link from 'next/link'
import { siteConfig } from '~/lib/siteConfig'

export function HeroSection() {
  const taglineParts = siteConfig.tagline.split('.')
  const titleParts = siteConfig.hero.title.split(' ')

  return (
    <section className="relative overflow-hidden bg-white pt-6 pb-10 lg:flex lg:h-[calc(100vh-var(--marketing-header-height))] lg:min-h-162.5 lg:items-center lg:pt-0 dark:bg-[#0A0A0A]">
      {/* Background glow for depth */}
      <div className="absolute top-[-10%] right-[-10%] -z-10 h-100 w-100 rounded-full bg-[#FF5A26]/5 blur-[100px]" />

      <div className="relative z-10 container mx-auto flex h-full max-w-6xl flex-col justify-between px-4 py-6 md:px-8 lg:py-10">
        <div className="grid flex-1 grid-cols-1 items-center gap-8 pt-12 lg:grid-cols-[1fr_1fr] lg:gap-0">
          {/* Left Side: Content */}
          <motion.div
            initial={{ opacity: 0, y: 15 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="z-10 flex flex-col items-start text-left lg:pr-4"
          >
            <h1 className="text-[2.4rem] leading-[1.1] font-bold tracking-tighter text-[#0A0A0A] md:text-[3rem] lg:text-[3.5rem] dark:text-white">
              <span className="text-[#FF5A26]">
                {taglineParts[0] || 'Scan'}.
              </span>{' '}
              <span>{(taglineParts[1] || 'Order').trim()}.</span>{' '}
              <span className="text-[#FF5A26]">
                {(taglineParts[2] || 'Enjoy').trim()}
              </span>
              <br />
              <span className="relative inline-block font-light text-[#A1A1AA]">
                {titleParts.slice(0, 3).join(' ')}
                <div className="absolute -top-3 -right-11">
                  <svg
                    width="36"
                    height="36"
                    viewBox="0 0 48 48"
                    fill="none"
                    className="h-9 w-9 text-[#FF5A26] drop-shadow-[0_0_10px_rgba(255,90,38,0.5)]"
                  >
                    <path
                      d="M30 14L36 8M34 22H42M38 30L44 36"
                      stroke="currentColor"
                      strokeWidth="5.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </div>
              </span>{' '}
              <br />
              {titleParts.slice(3, 5).join(' ')}{' '}
              <span className="relative inline-block text-[#22C55E]">
                {titleParts.slice(5).join(' ')}
                <div className="mt-1 h-1 w-20 rounded-full bg-linear-to-r from-[#22C55E] to-transparent" />
              </span>
            </h1>

            <p className="mt-5 max-w-sm text-[15px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
              Scan, order, and eat. {siteConfig.name} simplifies the dining
              experience by bringing the menu directly to your phone. Order when
              you&apos;re ready.
            </p>

            <div className="mt-8 flex w-full flex-col gap-4 sm:w-auto sm:flex-row">
              <Link
                href="/login"
                className="inline-flex h-[3.2rem] items-center justify-center rounded-full bg-[#FF5A26] px-8 text-[14px] font-bold text-white shadow-lg shadow-[#FF5A26]/20 transition-all hover:-translate-y-1"
              >
                {siteConfig.hero.cta.primary}
              </Link>
              <Link
                href="/demo"
                className="inline-flex h-[3.2rem] items-center justify-center rounded-full border-2 border-[#22C55E] bg-transparent px-8 text-[14px] font-bold text-[#22C55E] transition-all hover:-translate-y-1 hover:bg-[#22C55E]/5"
              >
                {siteConfig.hero.cta.secondary}
              </Link>
            </div>

            <div className="mt-14 flex w-full flex-col gap-8 sm:flex-row sm:gap-14">
              <div className="group flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-[#FF5A26] transition-all duration-300 group-hover:scale-110 group-hover:bg-[#FF5A26] group-hover:text-white dark:bg-orange-500/10">
                  <QrCode className="h-6 w-6" />
                </div>
                <div>
                  <h4 className="text-[15px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                    Instant QR Scan
                  </h4>
                  <p className="mt-0.5 text-[13px] font-medium text-[#71717A] dark:text-[#A1A1AA]">
                    No apps, no downloads
                  </p>
                </div>
              </div>

              <div className="group flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-[#FF5A26] transition-all duration-300 group-hover:scale-110 group-hover:bg-[#FF5A26] group-hover:text-white dark:bg-orange-500/10">
                  <ChefHat className="h-6 w-6" />
                </div>
                <div>
                  <h4 className="text-[15px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                    Direct Ordering
                  </h4>
                  <p className="mt-0.5 text-[13px] font-medium text-[#71717A] dark:text-[#A1A1AA]">
                    Straight to the kitchen
                  </p>
                </div>
              </div>
            </div>
          </motion.div>

          {/* Right Side: Phone ON Plate integration */}
          <div className="relative flex items-center justify-center lg:justify-start lg:pl-12">
            {/* The Large Plate */}
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.3, duration: 0.8 }}
              className="pointer-events-none absolute top-1/2 right-[-15%] z-0 hidden h-130 w-130 -translate-y-1/2 lg:right-[-25%] lg:block"
              style={{
                maskImage:
                  'radial-gradient(circle at center, black 45%, transparent 85%)',
                WebkitMaskImage:
                  'radial-gradient(circle at center, black 45%, transparent 85%)'
              }}
            >
              <Image
                src={siteConfig.hero.heroPlatter}
                alt="Vegetarian Sushi Platter"
                fill
                sizes="520px"
                className="object-contain mix-blend-multiply drop-shadow-[0_20px_40px_rgba(0,0,0,0.1)] dark:hidden"
              />
              <Image
                src={siteConfig.hero.heroPlatterDark}
                alt="Vegetarian Sushi Platter Dark"
                fill
                sizes="520px"
                className="hidden object-contain drop-shadow-[0_20px_40px_rgba(0,0,0,0.4)] dark:block"
              />
            </motion.div>

            {/* The Modern iPhone Mockup */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.2, duration: 0.6 }}
              className="relative z-10 h-120 w-58.75 shrink-0 rounded-[3.2rem] border-2 border-[#D1D1D6] bg-[#0A0A0A] p-2 shadow-[0_30px_60px_-15px_rgba(0,0,0,0.4)] md:h-135 md:w-66.25 md:p-2.5 lg:ml-0"
            >
              <div className="relative h-full w-full overflow-hidden rounded-[2.4rem] bg-white md:rounded-[2.2rem]">
                <Image
                  src={siteConfig.hero.heroScreen}
                  alt="Vegetarian Menu App UI"
                  fill
                  sizes="(min-width: 768px) 265px, 235px"
                  className="object-cover object-top"
                  priority
                />

                {/* Home Indicator Bar */}
                <div className="absolute bottom-1.5 left-1/2 z-30 h-1 w-24 -translate-x-1/2 rounded-full bg-black/30" />
              </div>

              {/* Dynamic Island */}
              <div className="absolute top-3 left-1/2 z-20 flex h-5 w-20 -translate-x-1/2 items-center justify-center rounded-full bg-[#0A0A0A] md:h-6 md:w-24">
                <div className="mr-2 ml-auto h-1.5 w-1.5 rounded-full bg-white/10"></div>
              </div>

              {/* Hardware buttons */}
              <div className="absolute top-22.5 -left-0.75 h-7.5 w-0.5 rounded-l-sm bg-[#0A0A0A]" />
              <div className="absolute top-35 -left-0.75 h-13.75 w-0.5 rounded-l-sm bg-[#0A0A0A]" />
              <div className="absolute top-51.25 -left-0.75 h-13.75 w-0.5 rounded-l-sm bg-[#0A0A0A]" />
              <div className="absolute top-40 -right-0.75 h-20 w-0.5 rounded-r-sm bg-[#0A0A0A]" />
            </motion.div>
          </div>
        </div>
      </div>
    </section>
  )
}
