'use client'

import {
  ArrowRight,
  BadgePercent,
  Building2,
  CheckCircle2,
  Pause,
  Play,
  QrCode,
  RadioTower,
  ReceiptText,
  type LucideIcon
} from 'lucide-react'
import { motion, useReducedMotion, type Variants } from 'motion/react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Logo } from '~/components/logo'
import { cn } from '~/lib/cn'
import { siteConfig } from '~/lib/siteConfig'
import {
  marketingDelay,
  marketingDuration,
  marketingEase,
  marketingInView
} from './motion'
import { PhoneNotch } from './phone-notch'

type FeatureItem = (typeof siteConfig.features.features)[number]

/** Observer targets stay geometrically still; children inherit hidden/visible. */
const previewContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      delayChildren: marketingDelay.start,
      staggerChildren: marketingDelay.stagger
    }
  }
}

const previewMediaVariants: Variants = {
  hidden: { opacity: 0, scale: 0.95 },
  visible: {
    opacity: 1,
    scale: 1,
    transition: { duration: marketingDuration.base, ease: marketingEase }
  }
}

const previewCopyVariants: Variants = {
  hidden: { opacity: 0, x: 20 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: marketingDuration.base, ease: marketingEase }
  }
}

const gridContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      delayChildren: marketingDelay.start,
      staggerChildren: marketingDelay.stagger
    }
  }
}

const columnVariants: Variants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: marketingDelay.stagger }
  }
}

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 15 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: marketingDuration.base, ease: marketingEase }
  }
}

const phoneCardVariants: Variants = {
  hidden: { opacity: 0, y: 30 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: marketingDuration.slow, ease: marketingEase }
  }
}

const successVariants: Variants = {
  hidden: { scale: 0.8, opacity: 0 },
  visible: {
    scale: 1,
    opacity: 1,
    transition: { delay: 0.55, duration: 0.9, type: 'spring' }
  }
}

const checkPathVariants: Variants = {
  hidden: { pathLength: 0 },
  visible: {
    pathLength: 1,
    transition: { duration: marketingDuration.base, delay: 0.85 }
  }
}

function FeatureCard({
  item,
  icon: Icon,
  iconToneClassName,
  iconClassName,
  glow = false
}: {
  item: FeatureItem
  icon: LucideIcon
  iconToneClassName: string
  iconClassName: string
  glow?: boolean
}) {
  return (
    <motion.article variants={cardVariants}>
      <div className="group bg-muted/50 dark:bg-card/40 rounded-[2.5rem] p-8 transition-[translate,box-shadow] duration-500 hover:-translate-y-1 hover:shadow-xl">
        <div
          className={cn(
            'relative mb-6 flex size-16 items-center justify-center rounded-2xl transition-transform duration-500',
            iconToneClassName,
            iconClassName
          )}
        >
          {glow ? (
            <div
              className="bg-success/5 absolute inset-0 rounded-full opacity-0 blur-2xl transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            />
          ) : null}
          <Icon
            className={cn('size-7 stroke-[1.75]', glow && 'relative')}
            aria-hidden="true"
          />
        </div>
        <h3 className="text-foreground mb-3 text-[18px] font-bold tracking-tight">
          {item.title}
        </h3>
        <p className="text-muted-foreground text-[13px] leading-relaxed font-medium">
          {item.description}
        </p>
      </div>
    </motion.article>
  )
}

export function DetailedFeatures() {
  const { features } = siteConfig
  const copy = siteConfig.marketing.features
  const items = features.features
  const reduceMotion = useReducedMotion()
  const videoRef = useRef<HTMLVideoElement>(null)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (reduceMotion) videoRef.current?.pause()
  }, [reduceMotion])

  const toggleDemo = () => {
    const video = videoRef.current
    if (!video) return
    if (video.paused) {
      void video.play()
      return
    }
    video.pause()
  }

  return (
    <section
      id="features"
      className="bg-background scroll-mt-(--marketing-header-height) overflow-x-hidden py-16"
    >
      <div className="container mx-auto max-w-6xl px-6 md:px-12">
        <motion.div
          className="mb-24 grid grid-cols-1 items-center gap-12 lg:grid-cols-5"
          initial="hidden"
          whileInView="visible"
          viewport={marketingInView}
          variants={previewContainerVariants}
        >
          <motion.div
            id="product-demo"
            variants={previewMediaVariants}
            className="relative scroll-mt-(--marketing-header-height) lg:col-span-3"
          >
            <div
              className="bg-primary/10 absolute -top-10 -right-10 -z-10 h-64 w-64 rounded-full blur-[100px]"
              aria-hidden="true"
            />
            <div
              className="bg-success/10 absolute -bottom-10 -left-10 -z-10 h-64 w-64 rounded-full blur-[100px]"
              aria-hidden="true"
            />

            <div className="group border-border bg-foreground shadow-foreground/20 dark:border-border/50 relative overflow-hidden rounded-[2.5rem] border shadow-2xl">
              <video
                ref={videoRef}
                src={siteConfig.hero.demoVideo}
                autoPlay={reduceMotion !== true}
                loop
                muted
                playsInline
                preload="metadata"
                aria-label={copy.demoLabel}
                aria-describedby="product-demo-description"
                onPlaying={() => setPlaying(true)}
                onPause={() => setPlaying(false)}
                className="h-full w-full scale-110 object-cover opacity-90 transition-opacity group-hover:opacity-100"
              />
              <button
                type="button"
                onClick={toggleDemo}
                aria-label={playing ? copy.pauseDemo : copy.playDemo}
                className="bg-background/80 text-foreground focus-visible:ring-ring/50 absolute right-4 bottom-4 z-10 flex h-10 w-10 items-center justify-center rounded-full focus-visible:ring-3 focus-visible:outline-none"
              >
                {playing ? (
                  <Pause className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Play className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            </div>
          </motion.div>

          <motion.div variants={previewCopyVariants} className="lg:col-span-2">
            <p className="text-muted-foreground mb-4 inline-flex items-center gap-2 text-[11px] font-black tracking-widest uppercase">
              <span className="bg-border h-px w-8" aria-hidden="true" />
              {copy.previewLabel}
            </p>

            <h2 className="text-foreground mb-6 text-[32px] leading-[1.1] font-bold tracking-tighter md:text-[48px]">
              {copy.previewLead} <br />
              <span className="text-primary">
                {copy.previewTitle.accent}
              </span>{' '}
              {copy.previewTitle.rest}
            </h2>

            <p
              id="product-demo-description"
              className="text-muted-foreground mb-8 text-[15px] leading-relaxed font-medium text-pretty"
            >
              {copy.previewDescription}
            </p>

            <ul className="mb-10 space-y-4">
              {copy.previewPoints.map(text => (
                <li
                  key={text}
                  className="text-foreground dark:text-muted-foreground flex items-center gap-3 text-[14px] font-semibold"
                >
                  <CheckCircle2
                    className="text-success h-4 w-4"
                    aria-hidden="true"
                  />
                  {text}
                </li>
              ))}
            </ul>

            <Link
              href="/m/ice-cream-parlor/table-1"
              className="group text-primary focus-visible:ring-ring/50 inline-flex items-center gap-2 rounded-sm text-[12px] font-black tracking-widest uppercase transition-[gap] hover:gap-3 focus-visible:ring-3 focus-visible:outline-none"
            >
              {copy.previewCta}
              <ArrowRight
                className="h-4 w-4 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </motion.div>
        </motion.div>

        <motion.div
          className="mb-16 grid grid-cols-1 gap-4 md:grid-cols-3"
          initial="hidden"
          whileInView="visible"
          viewport={marketingInView}
          variants={gridContainerVariants}
        >
          <motion.div className="flex flex-col gap-4" variants={columnVariants}>
            {items[0] && (
              <FeatureCard
                item={items[0]}
                icon={Building2}
                iconToneClassName="bg-primary/10 text-primary"
                iconClassName="group-hover:scale-110"
                glow
              />
            )}
            {items[1] && (
              <FeatureCard
                item={items[1]}
                icon={QrCode}
                iconToneClassName="bg-success/10 text-success"
                iconClassName="group-hover:rotate-6"
              />
            )}
          </motion.div>

          <motion.div className="flex flex-col gap-4" variants={columnVariants}>
            <motion.div
              variants={phoneCardVariants}
              aria-hidden="true"
              className="group bg-muted/50 dark:bg-card/40 relative flex aspect-4/5 items-start justify-center overflow-hidden rounded-[2.5rem]"
            >
              <div className="border-foreground bg-background dark:border-border dark:bg-card relative mt-12 flex aspect-9/18.5 w-4/5 flex-col overflow-hidden rounded-[2.5rem] border-6 shadow-2xl transition-[translate,scale] duration-700 group-hover:-translate-y-4 group-hover:scale-102">
                <PhoneNotch />
                <div className="flex h-8 w-full items-center justify-between px-8 pt-4">
                  <div className="text-foreground text-[10px] font-bold">
                    {copy.phoneTime}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <div className="bg-border h-1.5 w-1.5 rounded-full" />
                    <div className="bg-border h-2 w-3.5 rounded-sm" />
                  </div>
                </div>

                <div className="flex flex-1 flex-col items-center p-2 pt-8 text-center">
                  <div className="mb-4 flex h-32 w-19/20 items-center justify-center transition-transform duration-700 group-hover:scale-103">
                    <Logo size={96} showName={false} priority />
                  </div>

                  <motion.div
                    variants={successVariants}
                    className="relative mt-2"
                  >
                    <div className="bg-success/25 absolute inset-0 rounded-full blur-3xl" />
                    <svg
                      width="64"
                      height="64"
                      viewBox="0 0 48 48"
                      fill="none"
                      className="text-success relative"
                    >
                      <circle
                        cx="24"
                        cy="24"
                        r="22"
                        stroke="currentColor"
                        strokeWidth="2.5"
                        className="opacity-10"
                      />
                      <motion.path
                        variants={checkPathVariants}
                        d="M14 24L21 31L34 18"
                        stroke="currentColor"
                        strokeWidth="4"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    </svg>
                  </motion.div>
                </div>
              </div>

              <div className="bg-primary/5 absolute top-0 right-0 -z-10 h-64 w-64 rounded-full blur-[100px]" />
              <div className="bg-success/5 absolute bottom-0 left-0 -z-10 h-64 w-64 rounded-full blur-[100px]" />
            </motion.div>

            {items[2] && (
              <FeatureCard
                item={items[2]}
                icon={RadioTower}
                iconToneClassName="bg-primary/10 text-primary"
                iconClassName="group-hover:scale-110"
                glow
              />
            )}
          </motion.div>

          <motion.div className="flex flex-col gap-4" variants={columnVariants}>
            {items[3] && (
              <FeatureCard
                item={items[3]}
                icon={BadgePercent}
                iconToneClassName="bg-primary/10 text-primary"
                iconClassName="group-hover:-rotate-6"
              />
            )}
            {items[4] && (
              <FeatureCard
                item={items[4]}
                icon={ReceiptText}
                iconToneClassName="bg-success/10 text-success"
                iconClassName="group-hover:scale-110"
                glow
              />
            )}
          </motion.div>
        </motion.div>
      </div>
    </section>
  )
}
