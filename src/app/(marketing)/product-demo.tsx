'use client'

import { ArrowRight, CheckCircle2 } from 'lucide-react'
import { motion, type Variants } from 'motion/react'
import Link from 'next/link'
import { useRef } from 'react'
import { trackAnalyticsEvent } from '~/lib/analytics'
import { ANALYTICS_EVENTS, DEMO_TABLE } from '~/lib/constants'
import { siteConfig } from '~/lib/siteConfig'
import { tableMenuPath } from '~/lib/table-code'
import {
  marketingDelay,
  marketingDuration,
  marketingEase,
  marketingInView
} from './motion'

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

export function ProductDemo() {
  const copy = siteConfig.marketing.demo
  const playTracked = useRef(false)

  // The browser fires play again on every resume, so count the first one only
  const onVideoPlay = () => {
    if (playTracked.current) return

    playTracked.current = true
    trackAnalyticsEvent(ANALYTICS_EVENTS.videoStart, {
      video_title: copy.video.title
    })
  }

  return (
    <section
      id="product-demo"
      className="bg-background scroll-mt-(--marketing-header-height) overflow-x-hidden py-16"
    >
      <div className="container mx-auto max-w-6xl px-6 md:px-12">
        <motion.div
          className="grid grid-cols-1 items-center gap-12 lg:grid-cols-5"
          initial="hidden"
          whileInView="visible"
          viewport={marketingInView}
          variants={previewContainerVariants}
        >
          <motion.div
            variants={previewMediaVariants}
            className="relative order-2 lg:order-1 lg:col-span-3"
          >
            <div
              className="bg-primary/10 absolute -top-10 -right-10 -z-10 h-64 w-64 rounded-full blur-[100px]"
              aria-hidden="true"
            />
            <div
              className="bg-success/10 absolute -bottom-10 -left-10 -z-10 h-64 w-64 rounded-full blur-[100px]"
              aria-hidden="true"
            />

            <div className="border-border bg-foreground shadow-foreground/20 dark:border-border/50 relative overflow-hidden rounded-2xl border shadow-2xl">
              {/* Narrated tour: nothing downloads until the visitor presses play */}
              <video
                controls
                playsInline
                preload="none"
                onPlay={onVideoPlay}
                poster={copy.video.poster}
                aria-label={copy.demoLabel}
                aria-describedby="product-demo-description"
                className="aspect-video h-auto w-full"
              >
                <source src={copy.video.webm} type="video/webm" />
                <source src={copy.video.mp4} type="video/mp4" />
                <track
                  kind="captions"
                  src={copy.video.captions}
                  srcLang="en"
                  label={copy.captionsLabel}
                />
              </video>
            </div>
          </motion.div>

          <motion.div
            variants={previewCopyVariants}
            className="order-1 lg:order-2 lg:col-span-2"
          >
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
              href={tableMenuPath(DEMO_TABLE.restaurantSlug, DEMO_TABLE.code)}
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
      </div>
    </section>
  )
}
