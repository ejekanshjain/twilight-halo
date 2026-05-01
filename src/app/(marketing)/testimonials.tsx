'use client'

import { motion } from 'framer-motion'
import { Quote, Star } from 'lucide-react'
import Image from 'next/image'
import { siteConfig } from '~/lib/siteConfig'

export function Testimonials() {
  const { testimonials } = siteConfig

  return (
    <section className="bg-white py-32 dark:bg-[#0A0A0A]">
      <div className="container mx-auto max-w-6xl px-4 md:px-8">
        <div className="grid grid-cols-1 items-center gap-20 lg:grid-cols-2">
          {/* Left Side: Text & Quote */}
          <motion.div
            initial={{ opacity: 0, x: -30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <h2 className="text-[2.2rem] font-bold tracking-tighter text-[#0A0A0A] leading-[1.1] md:text-[3.5rem] dark:text-white">
              {testimonials.title} <span className="text-[#FF5A26]">{testimonials.highlight}</span> <br />
              {testimonials.suffix} <span className="font-light text-[#A1A1AA]">{testimonials.suffix === 'Saying' ? '' : testimonials.suffix}</span>
            </h2>
            <p className="mt-8 max-w-md text-[17px] font-medium leading-relaxed text-[#71717A] dark:text-[#A1A1AA]">
              {testimonials.description}
            </p>

            <div className="mt-16 relative rounded-[2.5rem] border border-[#F4F4F5] bg-[#FAFAFA] p-10 dark:border-zinc-800 dark:bg-zinc-900/50">
              <Quote className="absolute top-8 right-8 h-12 w-12 text-[#FF5A26]/10" />
              
              <div className="mb-8 flex items-center gap-4">
                <div className="relative h-14 w-14 overflow-hidden rounded-full border-2 border-white shadow-md">
                   <Image 
                     src={testimonials.featured.image} 
                     alt={testimonials.featured.author} 
                     fill 
                     className="object-cover"
                   />
                </div>
                <div>
                   <h4 className="text-[16px] font-bold text-[#0A0A0A] dark:text-white">{testimonials.featured.author}</h4>
                   <p className="text-[13px] font-medium text-[#71717A]">{testimonials.featured.role}</p>
                </div>
              </div>

              <p className="relative z-10 text-[18px] italic font-medium leading-relaxed text-[#0A0A0A] dark:text-[#E4E4E7]">
                "{testimonials.featured.quote}"
              </p>
              
              <div className="mt-8 flex gap-1 text-[#FF5A26]">
                {[1,2,3,4,5].map((s) => <Star key={s} className="h-4 w-4 fill-current" />)}
              </div>
            </div>
          </motion.div>

          {/* Right Side: High-End Restaurant Visual */}
          <motion.div
            initial={{ opacity: 0, x: 30 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
            className="relative h-[550px] w-full overflow-hidden rounded-[3.5rem] shadow-[0_40px_80px_-20px_rgba(0,0,0,0.2)] lg:h-[650px]"
          >
            <Image 
              src="/final-chicken.png" 
              alt="Premium Dining Experience" 
              fill 
              className="object-cover transition-transform duration-700 hover:scale-105"
            />
            
            {/* Elegant Floating Badge */}
            <div className="absolute top-8 left-8 flex items-center gap-3 rounded-full bg-white/20 px-6 py-3 backdrop-blur-xl border border-white/30">
               <div className="h-2 w-2 rounded-full bg-[#FF5A26]" />
               <span className="text-[13px] font-extrabold tracking-wide uppercase text-white">Top Rated Experience</span>
            </div>

            {/* Overlay Dish Info - Refined */}
            <div className="absolute bottom-10 left-10 right-10 flex items-center justify-between rounded-[2rem] bg-black/60 p-8 backdrop-blur-2xl border border-white/10">
              <div>
                <h3 className="text-[20px] font-bold text-white">Signature Platter</h3>
                <p className="text-[14px] font-medium text-white/60">Modern European Cuisine</p>
              </div>
              <button className="rounded-full bg-[#FF5A26] px-8 py-3.5 text-[14px] font-bold text-white transition-all hover:scale-105 hover:bg-[#FF6A36] active:scale-95 shadow-lg shadow-[#FF5A26]/30">
                Book Demo
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  )
}
