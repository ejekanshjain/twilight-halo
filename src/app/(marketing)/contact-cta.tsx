'use client'

import { ArrowRight, FileDown } from 'lucide-react'
import { motion, useInView } from 'motion/react'
import Link from 'next/link'
import { useRef } from 'react'
import { siteConfig } from '~/lib/siteConfig'
import { marketingInView, marketingReveal } from './motion'

export const ContactCTA = () => {
  const sectionRef = useRef<HTMLElement>(null)
  const isInView = useInView(sectionRef, marketingInView)
  const copy = siteConfig.marketing.contactCta
  const { productGuide, brochure } = siteConfig.marketing

  return (
    <section
      ref={sectionRef}
      className="bg-background relative overflow-hidden py-24"
    >
      <div
        className="bg-primary/10 absolute top-1/2 left-1/2 -z-10 size-125 -translate-x-1/2 -translate-y-1/2 rounded-full blur-[120px]"
        aria-hidden="true"
      />

      <div className="relative z-10 container mx-auto max-w-4xl px-6 text-center md:px-12">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={isInView ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
          transition={marketingReveal()}
        >
          <h2 className="text-foreground mb-6 text-[2.5rem] leading-[1.1] font-bold tracking-tighter md:text-[4rem]">
            {copy.titlePrefix}{' '}
            <span className="text-primary">{siteConfig.name}</span>
          </h2>

          <p className="text-muted-foreground mx-auto mb-12 max-w-xl text-[16px] leading-relaxed font-medium">
            {copy.description}
          </p>

          <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Link
              href="/login"
              className="group bg-primary text-primary-foreground shadow-primary/20 focus-visible:ring-ring/50 inline-flex h-14 items-center justify-center rounded-full px-10 text-[15px] font-bold shadow-xl transition-[background-color,box-shadow,translate] hover:-translate-y-1 focus-visible:ring-3 focus-visible:outline-none"
            >
              {copy.primaryCta}
              <ArrowRight
                className="ml-2 h-4 w-4 transition-transform group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
            <Link
              href="/#product-demo"
              className="border-success text-success hover:bg-success/5 focus-visible:ring-ring/50 inline-flex h-14 items-center justify-center rounded-full border-2 bg-transparent px-10 text-[15px] font-bold transition-[background-color,translate] hover:-translate-y-1 focus-visible:ring-3 focus-visible:outline-none"
            >
              {siteConfig.hero.cta.secondary}
            </Link>
          </div>

          <ul
            aria-label={copy.downloadsLabel}
            className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row sm:gap-8"
          >
            {[productGuide, brochure].map(file => (
              <li key={file.href}>
                <a
                  href={file.href}
                  download={file.fileName}
                  className="text-foreground hover:text-primary focus-visible:ring-ring/50 inline-flex min-h-11 items-center gap-2 rounded-sm text-[14px] font-semibold transition-colors focus-visible:ring-3 focus-visible:outline-none"
                >
                  <FileDown className="h-4 w-4" aria-hidden="true" />
                  {file.label}
                  <span className="text-muted-foreground font-medium">
                    ({copy.downloadFormat})
                  </span>
                </a>
              </li>
            ))}
          </ul>

          <p className="text-muted-foreground mt-8 text-[13px] font-medium">
            {copy.emailPrefix}{' '}
            <a
              href={`mailto:${siteConfig.contact.email}`}
              className="text-primary focus-visible:ring-ring/50 rounded-sm font-bold hover:underline focus-visible:ring-3 focus-visible:outline-none"
            >
              {siteConfig.contact.email}
            </a>
          </p>
        </motion.div>
      </div>
    </section>
  )
}
