'use client'

import { motion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { siteConfig } from '~/lib/siteConfig'

export function DetailedFeatures() {
  const { features } = siteConfig
  const items = features.features || []

  return (
    <section className="bg-white py-16 dark:bg-[#0A0A0A]">
      <div className="container mx-auto max-w-5xl px-6 md:px-12">
        {/* 1. KEY FEATURES BENTO GRID */}
        <div className="mb-16">
          <div className="mx-auto mb-10 max-w-3xl text-center">
            <motion.div
              initial={{ opacity: 0, y: 15 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
            >
              <h1 className="text-[2rem] leading-tight font-bold tracking-tighter text-[#0A0A0A] md:text-[3rem] dark:text-white">
                <span className="text-[#FF5A26]">{features.title}</span> {features.highlight}
              </h1>
              <p className="mx-auto mt-4 max-w-xl text-[14px] font-medium leading-relaxed text-[#71717A] dark:text-[#A1A1AA]">
                {features.description}
              </p>
            </motion.div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            {/* Column 1 */}
            <div className="flex flex-col gap-4">
              {/* Feature 1 */}
              {items[0] && (
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  className="rounded-[2rem] bg-[#F7F8F7] p-6 transition-all hover:shadow-lg dark:bg-zinc-900/40"
                >
                  <div className="relative mb-4 h-12 w-12">
                    <Image
                      src={items[0].illustration}
                      alt={items[0].title}
                      fill
                      className="object-contain"
                    />
                  </div>
                  <h3 className="mb-2 text-[16px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                    {items[0].title}
                  </h3>
                  <p className="mb-4 text-[12px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                    {items[0].description}
                  </p>
                  <Link
                    href="#"
                    className="inline-flex items-center gap-1 text-[10px] font-black tracking-widest text-[#FF5A26] uppercase"
                  >
                    LEARN MORE <ArrowRight className="h-3 w-3" />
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
                  className="rounded-[2rem] bg-[#F9F9F9] p-6 transition-all hover:shadow-lg dark:bg-zinc-900/40"
                >
                  <div className="relative mb-4 h-12 w-12">
                    <Image
                      src={items[1].illustration}
                      alt={items[1].title}
                      fill
                      className="object-contain"
                    />
                  </div>
                  <h3 className="mb-2 text-[16px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                    {items[1].title}
                  </h3>
                  <p className="mb-4 text-[12px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                    {items[1].description}
                  </p>
                  <Link
                    href="#"
                    className="inline-flex items-center gap-1 text-[10px] font-black tracking-widest text-[#FF5A26] uppercase"
                  >
                    LEARN MORE <ArrowRight className="h-3 w-3" />
                  </Link>
                </motion.div>
              )}
            </div>

            {/* Column 2 (Middle) */}
            <div className="flex flex-col gap-4">
              {/* Feature 3 (The Big One) */}
              <motion.div
                initial={{ opacity: 0, scale: 0.95 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                className="relative overflow-hidden rounded-[2rem] bg-[#FDFBF9] dark:bg-zinc-900/40 aspect-4/5 flex flex-col items-center justify-end"
              >
                <div className="absolute top-6 w-[75%] aspect-9/16 rounded-[1.5rem] border-4 border-zinc-100 bg-zinc-900 shadow-xl">
                  <Image
                    src="/perfect-ui-screen.png"
                    alt="App UI"
                    fill
                    className="rounded-[1.2rem] object-cover"
                  />
                </div>
              </motion.div>

              {/* Feature 4 */}
              {items[2] && (
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  className="rounded-[2rem] bg-[#F8F9FE] p-6 transition-all hover:shadow-lg dark:bg-zinc-900/40"
                >
                  <div className="relative mb-4 h-12 w-12">
                    <Image
                      src={items[2].illustration}
                      alt={items[2].title}
                      fill
                      className="object-contain"
                    />
                  </div>
                  <h3 className="mb-2 text-[16px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                    {items[2].title}
                  </h3>
                  <p className="mb-4 text-[12px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                    {items[2].description}
                  </p>
                  <Link
                    href="#"
                    className="inline-flex items-center gap-1 text-[10px] font-black tracking-widest text-[#FF5A26] uppercase"
                  >
                    LEARN MORE <ArrowRight className="h-3 w-3" />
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
                  className="rounded-[2rem] bg-[#F2FBF8] p-6 transition-all hover:shadow-lg dark:bg-zinc-900/40"
                >
                  <div className="relative mb-4 h-12 w-12">
                    <Image
                      src={items[3].illustration}
                      alt={items[3].title}
                      fill
                      className="object-contain"
                    />
                  </div>
                  <h3 className="mb-2 text-[16px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                    {items[3].title}
                  </h3>
                  <p className="mb-4 text-[12px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                    {items[3].description}
                  </p>
                  <Link
                    href="#"
                    className="inline-flex items-center gap-1 text-[10px] font-black tracking-widest text-[#FF5A26] uppercase"
                  >
                    LEARN MORE <ArrowRight className="h-3 w-3" />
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
                  className="rounded-[2rem] bg-[#F9F9F9] p-6 transition-all hover:shadow-lg dark:bg-zinc-900/40"
                >
                  <div className="relative mb-4 h-12 w-12">
                    <Image
                      src={items[4].illustration}
                      alt={items[4].title}
                      fill
                      className="object-contain"
                    />
                  </div>
                  <h3 className="mb-2 text-[16px] font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                    {items[4].title}
                  </h3>
                  <p className="mb-4 text-[12px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                    {items[4].description}
                  </p>
                  <Link
                    href="#"
                    className="inline-flex items-center gap-1 text-[10px] font-black tracking-widest text-[#FF5A26] uppercase"
                  >
                    LEARN MORE <ArrowRight className="h-3 w-3" />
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
