'use client'

import { Quote, Star, User } from 'lucide-react'
import { motion } from 'motion/react'
import { siteConfig } from '~/lib/siteConfig'

export function Testimonials() {
  const { testimonials } = siteConfig

  return (
    <section
      id="testimonials"
      className="relative overflow-hidden border-y border-zinc-100 bg-white py-16 lg:py-24 dark:border-zinc-900 dark:bg-[#0A0A0A]"
    >
      <div className="absolute top-1/2 left-1/2 -z-10 h-100 w-100 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF5A26]/5 blur-[100px]" />

      <div className="relative z-10 container mx-auto max-w-6xl px-6 md:px-12">
        <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-[1fr_1.2fr]">
          {/* Left Side: Refined Header */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="flex flex-col items-start text-left"
          >
            <div className="mb-4 inline-flex items-center gap-2 rounded-full bg-orange-50 px-3 py-1 text-[10px] font-black tracking-widest text-[#FF5A26] uppercase dark:bg-[#FF5A26]/10">
              <Star className="h-3 w-3 fill-current" />
              Trusted by Experts
            </div>
            <h2 className="mb-6 text-[2.2rem] leading-[1.1] font-bold tracking-tighter text-[#0A0A0A] md:text-[3rem] dark:text-white">
              {testimonials.title} <br />
              <span className="text-[#FF5A26]">
                {testimonials.highlight}
              </span>{' '}
              <br />
              <span className="font-light text-[#A1A1AA]">
                {testimonials.suffix}
              </span>
            </h2>
            <p className="max-w-sm text-[15px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
              {testimonials.description}
            </p>
          </motion.div>

          {/* Right Side: Compact Glass Card */}
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            whileInView={{ opacity: 1, scale: 1 }}
            viewport={{ once: true }}
            transition={{ duration: 0.8 }}
            className="relative overflow-hidden rounded-[2.5rem] border border-zinc-200/50 bg-white/40 p-8 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.05)] backdrop-blur-xl md:p-12 dark:border-zinc-800/50 dark:bg-zinc-900/40"
          >
            <Quote className="absolute -top-4 -right-4 h-24 w-24 rotate-12 text-[#FF5A26]/5" />

            <div className="relative z-10">
              <div className="mb-6 flex gap-1">
                {[1, 2, 3, 4, 5].map(s => (
                  <Star
                    key={s}
                    className="h-4 w-4 fill-[#FF5A26] text-[#FF5A26]"
                  />
                ))}
              </div>

              <blockquote className="mb-8">
                <p className="text-[18px] leading-snug font-bold tracking-tight text-[#0A0A0A] md:text-[22px] dark:text-white">
                  &ldquo;{testimonials.featured.quote}&rdquo;
                </p>
              </blockquote>

              <div className="flex items-center gap-4 border-t border-zinc-100 pt-8 dark:border-zinc-800/50">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-[16px] leading-none font-bold text-[#0A0A0A] dark:text-white">
                    {testimonials.featured.author}
                  </h4>
                  <p className="mt-1.5 text-[12px] font-black tracking-wider text-[#FF5A26] uppercase">
                    {testimonials.featured.role}
                  </p>
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
