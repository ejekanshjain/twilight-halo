'use client'

import { motion } from 'framer-motion'
import { Play, ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { siteConfig } from '~/lib/siteConfig'

export function VideoTour() {
  return (
    <section className="relative overflow-hidden bg-white py-24 dark:bg-[#0A0A0A]">
      {/* Background Decor */}
      <div className="absolute top-1/2 left-1/2 -z-10 h-[600px] w-[600px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#FF5A26]/5 blur-[120px]" />

      <div className="container mx-auto px-6 md:px-12">
        <div className="mx-auto mb-16 max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="mb-6 text-[32px] leading-[1.1] font-bold tracking-tighter text-[#0A0A0A] md:text-[56px] dark:text-white">
              Experience the <span className="text-[#FF5A26]">Grubbitt</span> flow.
            </h2>
            <p className="mx-auto max-w-2xl text-[16px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
              See how easy it is for your guests to scan, order, and pay. No apps, no friction—just a seamless dining experience.
            </p>
          </motion.div>
        </div>

        {/* Video Container - Cinematic Style */}
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="relative mx-auto max-w-5xl"
        >
              <div className="group relative overflow-hidden rounded-[2.5rem] border border-zinc-100 bg-black shadow-[0_50px_100px_-20px_rgba(0,0,0,0.4)] dark:border-white/10">
                <video
                  src={siteConfig.hero.demoVideo}
                  autoPlay
                  loop
                  muted
                  playsInline
                  className="h-full w-full scale-[1.10] object-cover opacity-90 transition-opacity group-hover:opacity-100"
                />
            
            {/* Play Button Overlay - subtle */}
            <div className="absolute inset-0 flex items-center justify-center bg-black/20 opacity-0 transition-opacity group-hover:opacity-100">
               <div className="flex h-20 w-20 items-center justify-center rounded-full bg-white/20 backdrop-blur-md">
                  <Play className="h-8 w-8 text-white fill-white" />
               </div>
            </div>
          </div>


          <div className="mt-16 text-center">
             <Link 
               href="/demo"
               className="group inline-flex items-center gap-2 text-[12px] font-black text-[#FF5A26] uppercase tracking-widest transition-all hover:gap-3"
             >
               Watch Full Product Tour <ArrowRight className="h-4 w-4" />
             </Link>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
