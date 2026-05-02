'use client'

import { motion } from 'framer-motion'
import { Quote, Star, User } from 'lucide-react'
import { siteConfig } from '~/lib/siteConfig'

export function Testimonials() {
  const { testimonials } = siteConfig

  return (
    <section className="relative overflow-hidden bg-white py-24 dark:bg-[#0A0A0A]">
      {/* Ambient background glow */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 -z-10 h-[500px] w-[500px] rounded-full bg-[#FF5A26]/5 blur-[120px]" />

      <div className="container relative z-10 mx-auto max-w-4xl px-6 md:px-12">
        {/* Section Header */}
        <div className="mb-16 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            <h2 className="text-[2.5rem] leading-[1.1] font-bold tracking-tighter text-[#0A0A0A] md:text-[3.5rem] dark:text-white">
              {testimonials.title} <span className="text-[#FF5A26]">{testimonials.highlight}</span> <br />
              <span className="text-[#A1A1AA] font-light">{testimonials.suffix}</span>
            </h2>
          </motion.div>
        </div>

        {/* Single Centered Testimonial Card */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
          className="relative mx-auto max-w-2xl overflow-hidden rounded-[3rem] bg-[#FAFAFA] p-10 md:p-16 dark:bg-zinc-900/50 border border-zinc-100 dark:border-zinc-800 shadow-[0_40px_80px_-20px_rgba(0,0,0,0.02)]"
        >
          {/* Large background quote icon */}
          <Quote className="absolute top-10 right-10 h-20 w-20 text-[#FF5A26]/5" />

          <div className="relative z-10">
            <div className="mb-8 flex justify-center gap-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <Star key={s} className="h-5 w-5 fill-[#FF5A26] text-[#FF5A26]" />
              ))}
            </div>

            <blockquote className="mb-12 text-center">
              <p className="text-[22px] md:text-[28px] font-bold tracking-tight text-[#0A0A0A] dark:text-white leading-[1.4]">
                "{testimonials.featured.quote}"
              </p>
            </blockquote>

            <div className="flex flex-col items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-zinc-200 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400">
                <User className="h-6 w-6" />
              </div>
              <div className="text-center">
                <h4 className="text-[18px] font-bold text-[#0A0A0A] dark:text-white">
                  {testimonials.featured.author}
                </h4>
                <p className="text-[14px] font-medium text-[#FF5A26]">
                  {testimonials.featured.role}
                </p>
              </div>
            </div>
          </div>
        </motion.div>

        {/* Minimalist Subtext */}
        <p className="mt-12 text-center text-[13px] font-medium text-[#71717A] dark:text-[#A1A1AA] uppercase tracking-widest opacity-60">
          Trusted by leading hospitality groups
        </p>
      </div>
    </section>
  )
}
