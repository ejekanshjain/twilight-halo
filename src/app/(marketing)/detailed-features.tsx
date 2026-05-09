'use client'

import { motion } from 'framer-motion'
import { ArrowRight, Play, CheckCircle2 } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { siteConfig } from '~/lib/siteConfig'

export function DetailedFeatures() {
  const { features } = siteConfig
  const items = features.features || []

  return (
    <section className="bg-white py-16 dark:bg-[#0A0A0A]">
      <div className="container mx-auto max-w-6xl px-6 md:px-12">
        
        {/* 1. CREATIVE VIDEO HERO (Integrated Features Intro) */}
        <div className="mb-24">
          <div className="grid grid-cols-1 items-center gap-12 lg:grid-cols-5">
            
            {/* Left: Cinematic Video Card (3/5 Space) */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ duration: 0.8 }}
              className="relative lg:col-span-3"
            >
              {/* Background Ambient Glow */}
              <div className="absolute -top-10 -right-10 -z-10 h-64 w-64 rounded-full bg-[#FF5A26]/10 blur-[100px]" />
              <div className="absolute -bottom-10 -left-10 -z-10 h-64 w-64 rounded-full bg-[#22C55E]/10 blur-[100px]" />

              <div className="group relative overflow-hidden rounded-[2.5rem] border border-zinc-100 bg-black shadow-[0_50px_100px_-20px_rgba(0,0,0,0.4)] dark:border-white/5">
                <video
                  src={siteConfig.hero.demoVideo}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="h-full w-full scale-[1.10] object-cover opacity-90 transition-opacity group-hover:opacity-100"
                />
                
                {/* Visual Accent: Play Icon Overlay */}
                <div className="absolute inset-0 flex items-center justify-center bg-black/20 pointer-events-none transition-opacity group-hover:opacity-0">
                   <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white/10 backdrop-blur-md">
                      <Play className="h-6 w-6 text-white fill-white" />
                   </div>
                </div>

                {/* Live Indicator */}
                <div className="absolute top-6 left-6 flex items-center gap-2 rounded-full bg-black/40 px-3 py-1 backdrop-blur-md">
                   <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#FF5A26]" />
                   <span className="text-[10px] font-bold text-white uppercase tracking-widest">Live Demo</span>
                </div>
              </div>
            </motion.div>

            {/* Right: Creative Typography & CTA (2/5 Space) */}
            <div className="lg:col-span-2">
              <motion.div
                initial={{ opacity: 0, x: 20 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: 0.2 }}
              >
                <div className="mb-4 inline-flex items-center gap-2 text-[11px] font-black text-[#71717A] uppercase tracking-widest">
                  <div className="h-px w-8 bg-zinc-200 dark:bg-zinc-800" />
                  Product Preview
                </div>
                
                <h2 className="mb-6 text-[32px] leading-[1.1] font-bold tracking-tighter text-[#0A0A0A] md:text-[48px] dark:text-white">
                  Experience the <br />
                  <span className="text-[#FF5A26]">Future</span> of Dining.
                </h2>
                
                <p className="mb-8 text-[15px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                  Discover how we help 500+ restaurants worldwide turn tables faster and increase average order values with smart QR ordering.
                </p>

                <ul className="mb-10 space-y-4">
                   {[
                     'No apps or downloads required',
                     'Real-time kitchen synchronization',
                     'Seamless digital payments'
                   ].map((text, i) => (
                     <li key={i} className="flex items-center gap-3 text-[14px] font-semibold text-[#0A0A0A] dark:text-zinc-300">
                        <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
                        {text}
                     </li>
                   ))}
                </ul>

                <Link
                  href="/demo"
                  className="group inline-flex items-center gap-2 text-[12px] font-black text-[#FF5A26] uppercase tracking-widest transition-all hover:gap-3"
                >
                  Watch Full Product Tour
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                </Link>
              </motion.div>
            </div>
          </div>
        </div>

        {/* 2. KEY FEATURES BENTO GRID (Deep Details) */}
        <div className="mb-16">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* Column 1 */}
            <div className="flex flex-col gap-4">
              {/* Feature 1 */}
              {items[0] && (
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  className="group rounded-[2.5rem] bg-[#F7F8F7] p-8 transition-all duration-500 hover:-translate-y-1 hover:shadow-xl dark:bg-zinc-900/40"
                >
                  <div className="relative mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-white transition-transform duration-500 group-hover:scale-110 dark:bg-zinc-800">
                    <div className="absolute inset-0 rounded-full bg-[#22C55E]/5 opacity-0 blur-2xl transition-opacity group-hover:opacity-100" />
                    <Image
                      src={items[0].illustration}
                      alt={items[0].title}
                      width={60}
                      height={60}
                      className="relative object-contain p-2"
                    />
                  </div>
                  <h3 className="mb-3 text-[18px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                    {items[0].title}
                  </h3>
                  <p className="mb-6 text-[13px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                    {items[0].description}
                  </p>
                  <Link
                    href="#"
                    className="inline-flex items-center gap-1 text-[10px] font-black tracking-widest text-[#FF5A26] uppercase transition-all hover:gap-2"
                  >
                    DISCOVER <ArrowRight className="h-3 w-3" />
                  </Link>
                </motion.div>
              )}

              {/* Feature 2 */}
              {items[1] && (
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.1 }}
                  className="group rounded-[2.5rem] bg-[#F9F9F9] p-8 transition-all duration-500 hover:-translate-y-1 hover:shadow-xl dark:bg-zinc-900/40"
                >
                  <div className="relative mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-white transition-transform duration-500 group-hover:rotate-6 dark:bg-zinc-800">
                    <Image
                      src={items[1].illustration}
                      alt={items[1].title}
                      width={60}
                      height={60}
                      className="object-contain p-2"
                    />
                  </div>
                  <h3 className="mb-3 text-[18px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                    {items[1].title}
                  </h3>
                  <p className="mb-6 text-[13px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                    {items[1].description}
                  </p>
                  <Link
                    href="#"
                    className="inline-flex items-center gap-1 text-[10px] font-black tracking-widest text-[#FF5A26] uppercase transition-all hover:gap-2"
                  >
                    EXPLORE <ArrowRight className="h-3 w-3" />
                  </Link>
                </motion.div>
              )}
            </div>

            {/* Column 2 (Middle) */}
            <div className="flex flex-col gap-4">
              {/* Feature 3 (The Cinematic Emerging Centerpiece) */}
              <motion.div
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
                className="group relative flex aspect-4/5 items-start justify-center overflow-hidden rounded-[2.5rem] bg-[#FAFAFA] dark:bg-zinc-900/40"
              >
                {/* 2D Minimalist Phone Frame - Emerging Style */}
                <div className="relative mt-12 flex aspect-9/18.5 w-[80%] flex-col overflow-hidden rounded-[2.5rem] border-[6px] border-[#0A0A0A] bg-white shadow-2xl transition-all duration-700 group-hover:-translate-y-4 group-hover:scale-[1.02] dark:border-white/10 dark:bg-[#0A0A0A]">
                  {/* Status Bar */}
                  <div className="flex h-8 w-full items-center justify-between px-8 pt-4">
                    <div className="text-[10px] font-bold text-black dark:text-white">
                      9:41
                    </div>
                    <div className="flex items-center gap-1.5">
                      <div className="h-1.5 w-1.5 rounded-full bg-zinc-200 dark:bg-zinc-800" />
                      <div className="h-2 w-3.5 rounded-sm bg-zinc-200 dark:bg-zinc-800" />
                    </div>
                  </div>

                  {/* Splash Screen Content */}
                  <div className="flex flex-1 flex-col items-center p-2 pt-8 text-center">
                    {/* Official Brand Logo */}
                    <div className="relative mb-4 h-32 w-[95%] transition-transform duration-700 group-hover:scale-[1.03]">
                      <Image
                        src={siteConfig.logo}
                        alt="Grubbitt Logo"
                        fill
                        className="object-contain dark:hidden"
                        priority
                      />
                      <Image
                        src={siteConfig.logoDark}
                        alt="Grubbitt Logo Dark"
                        fill
                        className="hidden object-contain dark:block"
                        priority
                      />
                    </div>

                    {/* Stylish Green Success Tick */}
                    <motion.div
                      initial={{ scale: 0.8, opacity: 0 }}
                      whileInView={{ scale: 1, opacity: 1 }}
                      transition={{ delay: 0.4, type: 'spring' }}
                      className="relative mt-2"
                    >
                      <div className="absolute inset-0 rounded-full bg-[#22C55E]/25 blur-3xl" />
                      <svg
                        width="64"
                        height="64"
                        viewBox="0 0 48 48"
                        fill="none"
                        xmlns="http://www.w3.org/2000/svg"
                        className="relative text-[#22C55E]"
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
                          initial={{ pathLength: 0 }}
                          whileInView={{ pathLength: 1 }}
                          transition={{ duration: 0.8, delay: 0.6 }}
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

                {/* Decorative Background Glows */}
                <div className="absolute top-0 right-0 -z-10 h-64 w-64 rounded-full bg-[#FF5A26]/5 blur-[100px]" />
                <div className="absolute bottom-0 left-0 -z-10 h-64 w-64 rounded-full bg-[#22C55E]/5 blur-[100px]" />
              </motion.div>

              {/* Feature 4 */}
              {items[2] && (
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  className="group rounded-[2.5rem] bg-[#F8F9FE] p-8 transition-all duration-500 hover:-translate-y-1 hover:shadow-xl dark:bg-zinc-900/40"
                >
                  <div className="relative mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-white transition-transform duration-500 group-hover:scale-110 dark:bg-zinc-800">
                    <div className="absolute inset-0 rounded-full bg-[#22C55E]/5 opacity-0 blur-2xl transition-opacity group-hover:opacity-100" />
                    <Image
                      src={items[2].illustration}
                      alt={items[2].title}
                      width={60}
                      height={60}
                      className="relative object-contain p-2"
                    />
                  </div>
                  <h3 className="mb-3 text-[18px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                    {items[2].title}
                  </h3>
                  <p className="mb-6 text-[13px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                    {items[2].description}
                  </p>
                  <Link
                    href="#"
                    className="inline-flex items-center gap-1 text-[10px] font-black tracking-widest text-[#FF5A26] uppercase transition-all hover:gap-2"
                  >
                    ACTIVATE <ArrowRight className="h-3 w-3" />
                  </Link>
                </motion.div>
              )}
            </div>

            {/* Column 3 */}
            <div className="flex flex-col gap-4">
              {/* Feature 5 */}
              {items[3] && (
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  className="group rounded-[2.5rem] bg-[#F2FBF8] p-8 transition-all duration-500 hover:-translate-y-1 hover:shadow-xl dark:bg-zinc-900/40"
                >
                  <div className="relative mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-white transition-transform duration-500 group-hover:-rotate-6 dark:bg-zinc-800">
                    <Image
                      src={items[3].illustration}
                      alt={items[3].title}
                      width={60}
                      height={60}
                      className="object-contain p-2"
                    />
                  </div>
                  <h3 className="mb-3 text-[18px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                    {items[3].title}
                  </h3>
                  <p className="mb-6 text-[13px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                    {items[3].description}
                  </p>
                  <Link
                    href="#"
                    className="inline-flex items-center gap-1 text-[10px] font-black tracking-widest text-[#FF5A26] uppercase transition-all hover:gap-2"
                  >
                    MANAGE <ArrowRight className="h-3 w-3" />
                  </Link>
                </motion.div>
              )}

              {/* Feature 6 */}
              {items[4] && (
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: 0.1 }}
                  className="group rounded-[2.5rem] bg-[#F9F9F9] p-8 transition-all duration-500 hover:-translate-y-1 hover:shadow-xl dark:bg-zinc-900/40"
                >
                  <div className="relative mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-white transition-transform duration-500 group-hover:scale-110 dark:bg-zinc-800">
                    <div className="absolute inset-0 rounded-full bg-[#22C55E]/5 opacity-0 blur-2xl transition-opacity group-hover:opacity-100" />
                    <Image
                      src={items[4].illustration}
                      alt={items[4].title}
                      width={60}
                      height={60}
                      className="relative object-contain p-2"
                    />
                  </div>
                  <h3 className="mb-3 text-[18px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                    {items[4].title}
                  </h3>
                  <p className="mb-6 text-[13px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                    {items[4].description}
                  </p>
                  <Link
                    href="#"
                    className="inline-flex items-center gap-1 text-[10px] font-black tracking-widest text-[#FF5A26] uppercase transition-all hover:gap-2"
                  >
                    VIEW LIVE <ArrowRight className="h-3 w-3" />
                  </Link>
                </motion.div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
