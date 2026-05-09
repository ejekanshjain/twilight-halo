'use client'

import { motion } from 'framer-motion'
import { ArrowLeft, CheckCircle2 } from 'lucide-react'
import Link from 'next/link'
import { siteConfig } from '~/lib/siteConfig'

export default function DemoPage() {
  return (
    <div className="flex min-h-screen flex-col bg-white font-sans antialiased dark:bg-[#0A0A0A]">
      {/* Top Bar / Navigation */}
      <header className="container mx-auto px-6 pt-8 md:px-12">
        <div className="flex flex-col gap-4">
          <Link
            href="/"
            className="group inline-flex items-center gap-2 text-[11px] font-black tracking-widest text-[#71717A] uppercase transition-colors hover:text-[#0A0A0A] dark:hover:text-white"
          >
            <ArrowLeft className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
            Return Home
          </Link>

          <div className="max-w-2xl">
            <h1 className="text-[28px] font-bold tracking-tight text-[#0A0A0A] md:text-[36px] dark:text-white">
              See <span className="text-[#FF5A26]">Grubbitt</span> in Action.
            </h1>
          </div>
        </div>
      </header>

      <main className="flex-1">
        <div className="container mx-auto px-6 py-8 md:px-12">
          {/* Main Demo Grid: 3/4 Video (Left), 1/4 Info (Right) */}
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-4">
            {/* Left Column: Large Video Demonstration (3/4 space) */}
            <motion.div
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 1, delay: 0.2 }}
              className="relative lg:col-span-3"
            >
              {/* Ambient background glows for depth */}
              <div className="absolute -top-10 -right-10 -z-10 h-64 w-64 rounded-full bg-[#FF5A26]/5 blur-[100px]" />
              <div className="absolute -bottom-10 -left-10 -z-10 h-64 w-64 rounded-full bg-[#22C55E]/5 blur-[100px]" />

              <div className="group relative aspect-video w-full overflow-hidden rounded-[2.5rem] border border-zinc-100 bg-black shadow-[0_40px_100px_-20px_rgba(0,0,0,0.3)] dark:border-white/10">
                <video
                  src={siteConfig.hero.demoVideo}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="h-full w-full scale-[1.10] object-cover"
                />
              </div>
            </motion.div>

            {/* Right Column: Key Details (1/4 space) */}
            <motion.div
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.8, delay: 0.3 }}
              className="flex flex-col justify-center lg:col-span-1"
            >
              <div className="space-y-8">
                <p className="text-[15px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                  Discover how we help 500+ restaurants worldwide turn tables
                  faster and increase average order values with smart QR
                  ordering.
                </p>

                <div className="space-y-6">
                  <h4 className="text-[12px] font-black tracking-[0.2em] text-[#0A0A0A] uppercase dark:text-white">
                    What you'll see:
                  </h4>

                  <ul className="space-y-5">
                    {[
                      'Instant QR menu generation',
                      'Real-time order tracking',
                      'Automated tax & billing'
                    ].map((item, idx) => (
                      <li key={idx} className="flex items-start gap-3">
                        <div className="mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[#22C55E]/10 text-[#22C55E]">
                          <CheckCircle2 className="h-3 w-3" />
                        </div>
                        <span className="text-[14px] font-semibold text-[#0A0A0A] dark:text-zinc-300">
                          {item}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Additional Small CTA for context */}
                <div className="pt-4">
                  <Link
                    href="/register"
                    className="inline-flex items-center text-[12px] font-bold tracking-wider text-[#FF5A26] uppercase transition-colors hover:text-[#FF5A26]/80"
                  >
                    Start Free Trial
                    <span className="ml-2">→</span>
                  </Link>
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </main>
    </div>
  )
}
