'use client'

import { Quote, Star, User } from 'lucide-react'
import { motion, useInView } from 'motion/react'
import { useRef } from 'react'
import { siteConfig } from '~/lib/siteConfig'
import {
  marketingDelay,
  marketingDuration,
  marketingInView,
  marketingReveal
} from './motion'

export function Testimonials() {
  const { testimonials } = siteConfig
  const copy = siteConfig.marketing.testimonials
  const sectionRef = useRef<HTMLElement>(null)
  const isInView = useInView(sectionRef, marketingInView)

  return (
    <section
      ref={sectionRef}
      id="testimonials"
      className="border-border bg-background relative scroll-mt-(--marketing-header-height) overflow-hidden border-y py-16 lg:py-24"
    >
      <div
        className="bg-primary/5 absolute top-1/2 left-1/2 -z-10 h-100 w-100 -translate-x-1/2 -translate-y-1/2 rounded-full blur-[100px]"
        aria-hidden="true"
      />

      <div className="relative z-10 container mx-auto max-w-6xl px-6 md:px-12">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1fr_1.2fr]">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={isInView ? { opacity: 1, x: 0 } : { opacity: 0, x: -20 }}
            transition={marketingReveal()}
            className="flex flex-col items-start text-left"
          >
            <p className="bg-primary/10 text-primary mb-4 inline-flex items-center gap-2 rounded-full px-3 py-1 text-[10px] font-black tracking-widest uppercase">
              <Star className="h-3 w-3 fill-current" aria-hidden="true" />
              {copy.badge}
            </p>
            <h2 className="text-foreground mb-6 text-[2.2rem] leading-[1.1] font-bold tracking-tighter text-balance md:text-[3rem]">
              {testimonials.title} <br />
              <span className="text-primary">
                {testimonials.highlight}
              </span>{' '}
              <br />
              <span className="text-muted-foreground font-light">
                {testimonials.suffix}
              </span>
            </h2>
            <p className="text-muted-foreground max-w-sm text-[15px] leading-relaxed font-medium text-pretty">
              {testimonials.description}
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={
              isInView ? { opacity: 1, scale: 1 } : { opacity: 0, scale: 0.95 }
            }
            transition={marketingReveal(
              marketingDelay.stagger,
              marketingDuration.slow
            )}
            className="border-border/50 bg-card/40 shadow-foreground/5 relative overflow-hidden rounded-[2.5rem] border p-8 shadow-2xl backdrop-blur-xl md:p-12"
          >
            <Quote
              className="text-primary/5 absolute -top-4 -right-4 h-24 w-24 rotate-12"
              aria-hidden="true"
            />

            <div className="relative z-10">
              <div
                className="mb-6 flex gap-1"
                role="img"
                aria-label={copy.starRating}
              >
                {Array.from({ length: 5 }, (_, index) => (
                  <Star
                    key={index}
                    className="fill-primary text-primary h-4 w-4"
                    aria-hidden="true"
                  />
                ))}
              </div>

              <blockquote>
                <p className="text-foreground mb-8 text-[18px] leading-snug font-bold tracking-tight md:text-[22px]">
                  &ldquo;{testimonials.featured.quote}&rdquo;
                </p>
                <footer className="border-border flex items-center gap-4 border-t pt-8">
                  <div className="bg-muted text-muted-foreground flex h-12 w-12 shrink-0 items-center justify-center rounded-full">
                    <User className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-foreground text-[16px] leading-none font-bold">
                      {testimonials.featured.author}
                    </p>
                    <p className="text-primary mt-1.5 text-[12px] font-black tracking-wider uppercase">
                      {testimonials.featured.role}
                    </p>
                  </div>
                </footer>
              </blockquote>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
