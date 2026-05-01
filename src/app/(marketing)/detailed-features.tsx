'use client'

import { motion } from 'framer-motion'
import Image from 'next/image'
import { siteConfig } from '~/lib/siteConfig'

export function DetailedFeatures() {
  const { features } = siteConfig

  return (
    <section className="py-20">
      <div className="container mx-auto max-w-5xl px-6 md:px-12">
        <div className="mb-20 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          >
            <h2 className="text-3xl font-bold tracking-tighter text-[#0A0A0A] md:text-4xl dark:text-white">
              {features.title}{' '}
              <span className="text-[#FF5A26]">{features.highlight}</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-[15px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
              {features.description}
            </p>
          </motion.div>
        </div>

        <div className="flex flex-col gap-16 md:gap-24">
          {features.features.map((feature, index) => {
            const isEven = index % 2 === 0
            return (
              <motion.div
                key={index}
                initial={{ opacity: 0, y: 30 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-100px' }}
                transition={{
                  duration: 0.8,
                  ease: [0.16, 1, 0.3, 1],
                  delay: 0.1
                }}
                className={`flex flex-col items-center gap-10 md:gap-20 ${
                  isEven ? 'md:flex-row' : 'md:flex-row-reverse'
                }`}
              >
                {/* Illustration */}
                <div className="flex w-full flex-1 justify-center">
                  <motion.div
                    initial={{ scale: 0.9, opacity: 0 }}
                    whileInView={{ scale: 1, opacity: 1 }}
                    viewport={{ once: true }}
                    transition={{ duration: 1, ease: [0.16, 1, 0.3, 1] }}
                    className="relative aspect-4/3 w-full max-w-[340px]"
                  >
                    <Image
                      src={feature.illustration}
                      alt={feature.title}
                      fill
                      className="object-contain"
                    />
                  </motion.div>
                </div>

                {/* Text */}
                <div className="flex-1 space-y-4 text-center md:text-left">
                  <h3 className="text-xl font-bold tracking-tight text-[#0A0A0A] md:text-2xl dark:text-white">
                    {feature.title}
                  </h3>
                  <div className="space-y-3">
                    <p className="text-[15px] leading-relaxed text-[#71717A] md:text-[16px] dark:text-[#A1A1AA]">
                      {feature.description}
                    </p>
                    <ul className="grid grid-cols-2 items-center gap-x-4 gap-y-2 pt-2 md:items-start">
                      {[
                        'Real-time sync',
                        'Easy setup',
                        'Customizable',
                        'Secure'
                      ].map((item, i) => (
                        <motion.li
                          key={i}
                          initial={{ opacity: 0, x: -5 }}
                          whileInView={{ opacity: 1, x: 0 }}
                          viewport={{ once: true }}
                          transition={{ delay: 0.4 + i * 0.1 }}
                          className="flex items-center gap-2 text-[13px] font-medium text-[#71717A] dark:text-[#A1A1AA]"
                        >
                          <div className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#FF5A26]/30" />
                          {item}
                        </motion.li>
                      ))}
                    </ul>
                  </div>
                </div>
              </motion.div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
