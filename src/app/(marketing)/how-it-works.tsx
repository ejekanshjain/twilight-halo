'use client'

import { motion } from 'framer-motion'
import { ChefHat, Layout, QrCode, UserPlus } from 'lucide-react'
import { siteConfig } from '~/lib/siteConfig'

const stepIcons = {
  UserPlus: UserPlus,
  Layout: Layout,
  QrCode: QrCode,
  ChefHat: ChefHat
}

export function HowItWorks() {
  const { howItWorks } = siteConfig

  return (
    <div className="flex flex-col bg-white font-sans antialiased dark:bg-[#0A0A0A]">
      {/* 1. STEPS SECTION */}
      <section className="bg-[#FAFAFA] py-24 dark:bg-zinc-900/10">
        <div className="container mx-auto max-w-5xl px-6 md:px-12">
          <div className="mb-20 text-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <h2 className="text-[2.5rem] leading-tight font-bold tracking-tighter text-[#0A0A0A] md:text-[3.5rem] dark:text-white">
                {howItWorks.title.split(' ').slice(0, 2).join(' ')}{' '}
                <span className="text-[#FF5A26]">{howItWorks.title.split(' ').slice(2, 4).join(' ')}</span>{' '}
                {howItWorks.title.split(' ').slice(4).join(' ')}
              </h2>
              <p className="mx-auto mt-6 max-w-2xl text-lg font-medium text-[#71717A] dark:text-[#A1A1AA]">
                {howItWorks.description}
              </p>
            </motion.div>
          </div>

          <div className="grid gap-12 md:grid-cols-4">
            {howItWorks.steps.map((item, i) => {
              const Icon = stepIcons[item.icon as keyof typeof stepIcons] || Layout
              const stepNumber = (i + 1).toString().padStart(2, '0')
              return (
                <motion.div
                  key={i}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: i * 0.1 }}
                  className="group relative"
                >
                  <div className="mb-6 flex items-center justify-between">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#FF5A26] shadow-sm transition-all group-hover:bg-[#FF5A26] group-hover:text-white dark:bg-zinc-800">
                      <Icon className="h-6 w-6" />
                    </div>
                    <span className="text-4xl font-black text-[#F3F4F6] transition-colors group-hover:text-[#FF5A26]/10 dark:text-zinc-800">
                      {stepNumber}
                    </span>
                  </div>
                  <div className="space-y-3">
                    <h3 className="text-xl font-bold tracking-tight text-[#0A0A0A] dark:text-white">
                      {item.title}
                    </h3>
                    <p className="text-[14px] leading-relaxed font-medium text-[#71717A] dark:text-[#A1A1AA]">
                      {item.description}
                    </p>
                  </div>
                </motion.div>
              )
            })}
          </div>
        </div>
      </section>

      {/* 3. TEAMS SECTION */}
      <section className="py-20">
        <div className="container mx-auto max-w-5xl px-6 md:px-12">
          <div className="mb-16 text-center">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <h2 className="text-3xl font-bold tracking-tighter text-[#0A0A0A] dark:text-white">
                Built for{' '}
                <span className="text-[#A1A1AA]">Hospitality Teams</span>
              </h2>
            </motion.div>
          </div>

          <div className="grid gap-8 md:grid-cols-3">
            {[
              {
                role: 'Owners & Operators',
                title: 'Clarity across outlets',
                bullets: [
                  'Consolidated dashboard',
                  'Role-based access',
                  'Dine-in & Takeaway'
                ]
              },
              {
                role: 'Managers & Staff',
                title: 'Smoother shifts',
                bullets: [
                  'QR Table Ordering',
                  'Instant KDS Sync',
                  'Automatic Billing'
                ]
              },
              {
                role: 'Cloud Kitchens',
                title: 'Scale without control loss',
                bullets: [
                  'Central Control',
                  'Multi-currency ready',
                  'API-first Foundation'
                ]
              }
            ].map((card, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, scale: 0.95 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1 }}
                className="space-y-4 rounded-xl border border-zinc-100 p-8 text-center md:text-left dark:border-zinc-800"
              >
                <span className="text-[10px] font-bold tracking-widest text-[#FF5A26] uppercase">
                  {card.role}
                </span>
                <h3 className="text-lg font-bold text-[#0A0A0A] dark:text-white">
                  {card.title}
                </h3>
                <ul className="inline-block space-y-2 md:block">
                  {card.bullets.map((bullet, idx) => (
                    <li
                      key={idx}
                      className="flex items-center justify-center gap-3 text-[13px] font-medium text-[#71717A] md:justify-start dark:text-[#A1A1AA]"
                    >
                      <div className="h-1 w-1 rounded-full bg-[#FF5A26]/40" />
                      {bullet}
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
