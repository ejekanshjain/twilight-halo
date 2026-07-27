'use client'

import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { siteConfig } from '~/lib/siteConfig'

export const ContactCTA = () => {
  return (
    <section className="relative overflow-hidden bg-white py-24 dark:bg-[#0A0A0A]">
      {/* Ambient background glow */}
      <div className="absolute top-1/2 left-1/2 -z-10 h-[500px] w-[500px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF5A26]/10 blur-[120px]" />

      <div className="relative z-10 container mx-auto max-w-4xl px-6 text-center md:px-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="flex flex-col items-center"
        >
          <h2 className="mb-6 text-[2.5rem] leading-[1.1] font-bold tracking-tighter text-[#0A0A0A] md:text-[4rem] dark:text-white">
            Ready to Grow With{' '}
            <span className="text-[#FF5A26]">{siteConfig.name}</span>
            <span className="font-light text-[#A1A1AA]">?</span>
          </h2>

          <p className="mx-auto mb-12 max-w-xl text-[16px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
            Start with a free account and explore digital menus, QR ordering,
            and smart billing. Reach out to us anytime if you need a tailored
            setup.
          </p>

          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <Link
              href="/login"
              className="group inline-flex h-14 items-center justify-center rounded-full bg-[#FF5A26] px-10 text-[15px] font-bold text-white shadow-xl shadow-[#FF5A26]/20 transition-all hover:-translate-y-1"
            >
              Get started for free
              <ArrowRight className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              href="/demo"
              className="inline-flex h-14 items-center justify-center rounded-full border-2 border-[#22C55E] bg-transparent px-10 text-[15px] font-bold text-[#22C55E] transition-all hover:-translate-y-1 hover:bg-[#22C55E]/5"
            >
              {siteConfig.hero.cta.secondary}
            </Link>
          </div>

          <p className="mt-10 text-[13px] font-medium text-[#71717A] dark:text-[#A1A1AA]">
            Prefer talking first? Email us at{' '}
            <a
              href={`mailto:${siteConfig.contact.email}`}
              className="font-bold text-[#FF5A26] hover:underline"
            >
              {siteConfig.contact.email}
            </a>
          </p>
        </motion.div>
      </div>
    </section>
  )
}
