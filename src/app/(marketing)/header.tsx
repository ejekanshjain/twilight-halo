'use client'

import { AnimatePresence, motion } from 'framer-motion'
import { Menu, X } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useState } from 'react'
import { ThemeToggle } from '~/components/theme-toggle'
import { Button } from '~/components/ui/button'
import { siteConfig } from '~/lib/siteConfig'

export function MarketingHeader() {
  const [isOpen, setIsOpen] = useState(false)

  const navLinks = [
    { name: 'Features', href: '/#features' },
    { name: 'How it Works', href: '/#how-it-works' },
    { name: 'Reviews', href: '/#testimonials' },
    { name: 'Pricing', href: '/pricing' },
    { name: 'Contact', href: '/contact-us' }
  ]

  return (
    <header className="fixed top-0 z-100 w-full border-b border-zinc-200/50 bg-white transition-all duration-300 dark:border-white/5 dark:bg-[#0A0A0A]">
      <div className="container mx-auto flex h-20 items-center justify-between px-4 md:h-24 md:px-8">
        {/* LEFT: Identity */}
        <Link
          href="/"
          className="flex shrink-0 items-center transition-transform hover:scale-[1.02]"
        >
          {siteConfig.logo ? (
            <>
              <Image
                src={siteConfig.logo}
                alt={siteConfig.name}
                width={240}
                height={72}
                className="h-12 w-auto object-contain md:h-16 dark:hidden"
                priority
              />
              <Image
                src={siteConfig.logoDark}
                alt={siteConfig.name}
                width={240}
                height={72}
                className="hidden h-12 w-auto object-contain md:h-16 dark:block"
                priority
              />
            </>
          ) : (
            <span className="text-xl font-black tracking-tighter text-[#0A0A0A] md:text-2xl dark:text-white">
              {siteConfig.name.toUpperCase()}
            </span>
          )}
        </Link>

        {/* CENTER: Exploration (Desktop) */}
        <nav className="hidden items-center gap-10 lg:flex">
          {navLinks.map(link => (
            <Link
              key={link.name}
              href={link.href}
              className="group relative py-2 text-[14px] font-semibold tracking-tight text-zinc-600 transition-colors hover:text-[#0A0A0A] dark:text-zinc-400 dark:hover:text-white"
            >
              {link.name}
              <span className="absolute bottom-0 left-1/2 h-0.5 w-0 -translate-x-1/2 bg-[#FF5A26] transition-all duration-300 group-hover:w-full" />
            </Link>
          ))}
        </nav>

        {/* RIGHT: Action */}
        <div className="flex items-center gap-2 md:gap-8">
          <div className="hidden items-center gap-8 md:flex">
            <ThemeToggle />
            <Link
              href="/login"
              className="text-[14px] font-semibold tracking-tight text-zinc-700 transition-colors hover:text-[#0A0A0A] dark:text-zinc-300 dark:hover:text-white"
            >
              Log In
            </Link>
          </div>

          <Button
            asChild
            className="rounded-full bg-[#FF5A26] px-5 py-5 text-[12px] font-bold text-white shadow-xl shadow-[#FF5A26]/20 transition-all hover:-translate-y-1 hover:bg-[#FF5A26]/90 active:scale-95 md:px-8 md:py-6 md:text-[14px]"
          >
            <Link href="/login">Start for Free</Link>
          </Button>

          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setIsOpen(!isOpen)}
            className="relative z-50 flex h-10 w-10 items-center justify-center rounded-full bg-zinc-50 text-[#0A0A0A] lg:hidden dark:bg-zinc-900 dark:text-white"
          >
            {isOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* MOBILE OVERLAY - FULL SCREEN */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="fixed inset-0 z-40 h-screen w-full bg-white lg:hidden dark:bg-[#0A0A0A]"
          >
            <div className="flex h-full flex-col items-center justify-center gap-8 p-12 text-center">
              {navLinks.map((link, i) => (
                <motion.div
                  key={link.name}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 + i * 0.05 }}
                >
                  <Link
                    href={link.href}
                    onClick={() => setIsOpen(false)}
                    className="text-[32px] font-bold tracking-tighter text-zinc-900 dark:text-white"
                  >
                    {link.name}
                  </Link>
                </motion.div>
              ))}

              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.3 }}
                className="mt-8 flex w-full flex-col gap-6"
              >
                <div className="h-px w-full bg-zinc-100 dark:bg-zinc-900" />
                <Link
                  href="/login"
                  onClick={() => setIsOpen(false)}
                  className="text-[20px] font-bold text-zinc-900 dark:text-white"
                >
                  Log In to Dashboard
                </Link>
                <div className="flex justify-center">
                  <ThemeToggle />
                </div>
              </motion.div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}
