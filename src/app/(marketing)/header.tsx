'use client'

import { Menu, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Logo } from '~/components/logo'
import { ThemeToggle } from '~/components/theme-toggle'
import { Button } from '~/components/ui/button'
import { cn } from '~/lib/cn'
import { siteConfig } from '~/lib/siteConfig'

const MOBILE_NAV_ID = 'marketing-mobile-nav'

export function MarketingHeader() {
  const [isOpen, setIsOpen] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)
  const firstLinkRef = useRef<HTMLAnchorElement>(null)
  const mobileNavRef = useRef<HTMLElement>(null)
  const { header } = siteConfig.marketing

  useEffect(() => {
    if (!isOpen) return

    firstLinkRef.current?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsOpen(false)
        requestAnimationFrame(() => toggleRef.current?.focus())
        return
      }

      if (event.key !== 'Tab') return

      const linksAndButtons =
        mobileNavRef.current?.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled])'
        )
      const firstItem = linksAndButtons?.[0]
      const lastItem = linksAndButtons?.[linksAndButtons.length - 1]

      if (event.shiftKey && document.activeElement === firstItem) {
        event.preventDefault()
        lastItem?.focus()
      } else if (!event.shiftKey && document.activeElement === lastItem) {
        event.preventDefault()
        firstItem?.focus()
      }
    }

    const desktopMedia = window.matchMedia('(min-width: 64rem)')
    const closeAtDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setIsOpen(false)
    }

    document.addEventListener('keydown', onKeyDown)
    desktopMedia.addEventListener('change', closeAtDesktop)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKeyDown)
      desktopMedia.removeEventListener('change', closeAtDesktop)
      document.body.style.overflow = previousOverflow
    }
  }, [isOpen])

  return (
    <header className="border-border/50 bg-background fixed top-0 z-100 w-full border-b transition-[background-color,border-color] duration-300">
      <div className="flex min-w-0 items-center justify-between gap-2 p-1 md:px-8">
        <Link
          href="/"
          className="focus-visible:ring-ring/50 flex shrink-0 items-center rounded-md transition-transform hover:scale-102 focus-visible:ring-3 focus-visible:outline-none"
        >
          <Logo size={40} priority className="text-xl md:text-2xl" />
        </Link>

        <nav
          aria-label={header.primaryNavigationLabel}
          className="hidden items-center gap-6 lg:flex xl:gap-10"
        >
          {header.navigation.map(link => (
            <Link
              key={link.label}
              href={link.href}
              className="group text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 relative rounded-sm py-2 text-[14px] font-semibold tracking-tight transition-colors focus-visible:ring-3 focus-visible:outline-none"
            >
              {link.label}
              <span
                className="bg-primary absolute bottom-0 left-1/2 h-0.5 w-0 -translate-x-1/2 transition-[width] duration-300 group-hover:w-full"
                aria-hidden="true"
              />
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2 md:gap-8">
          <div className="hidden items-center gap-8 md:flex">
            <ThemeToggle />
            <Link
              href="/login"
              className="text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 rounded-sm text-[14px] font-semibold tracking-tight transition-colors focus-visible:ring-3 focus-visible:outline-none"
            >
              {header.login}
            </Link>
          </div>

          <Button
            asChild
            className="bg-primary text-primary-foreground shadow-primary/20 hover:bg-primary/90 rounded-full px-5 py-5 text-[12px] font-bold shadow-xl transition-[background-color,box-shadow,translate,scale] hover:-translate-y-1 active:scale-95 md:px-8 md:py-6 md:text-[14px]"
          >
            <Link href="/login">{header.primaryCta}</Link>
          </Button>

          <button
            ref={toggleRef}
            type="button"
            onClick={() => setIsOpen(true)}
            aria-label={header.openMenu}
            aria-expanded={isOpen}
            aria-controls={MOBILE_NAV_ID}
            className={cn(
              'bg-muted/50 text-foreground dark:bg-card focus-visible:ring-ring/50 relative z-50 flex h-10 w-10 items-center justify-center rounded-full focus-visible:ring-3 focus-visible:outline-none lg:hidden',
              isOpen && 'pointer-events-none invisible'
            )}
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <AnimatePresence>
        {isOpen && (
          <motion.nav
            ref={mobileNavRef}
            id={MOBILE_NAV_ID}
            role="dialog"
            aria-modal="true"
            aria-label={header.mobileNavigationLabel}
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="bg-background fixed inset-0 z-40 flex flex-col items-center justify-center-safe gap-8 overflow-y-auto overscroll-contain p-12 text-center lg:hidden"
          >
            <button
              type="button"
              onClick={() => {
                setIsOpen(false)
                requestAnimationFrame(() => toggleRef.current?.focus())
              }}
              aria-label={header.closeMenu}
              className="bg-muted/50 text-foreground dark:bg-card focus-visible:ring-ring/50 absolute top-1 right-1 z-50 flex h-10 w-10 items-center justify-center rounded-full focus-visible:ring-3 focus-visible:outline-none md:right-8"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>

            {header.navigation.map((link, i) => (
              <motion.div
                key={link.label}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 + i * 0.05 }}
              >
                <Link
                  ref={i === 0 ? firstLinkRef : undefined}
                  href={link.href}
                  onClick={() => setIsOpen(false)}
                  className="text-foreground focus-visible:ring-ring/50 rounded-sm text-[32px] font-bold tracking-tighter focus-visible:ring-3 focus-visible:outline-none"
                >
                  {link.label}
                </Link>
              </motion.div>
            ))}

            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ delay: 0.3 }}
              className="mt-8 flex w-full flex-col gap-6"
            >
              <div className="bg-muted h-px w-full" aria-hidden="true" />
              <Link
                href="/login"
                onClick={() => setIsOpen(false)}
                className="text-foreground focus-visible:ring-ring/50 rounded-sm text-[20px] font-bold focus-visible:ring-3 focus-visible:outline-none"
              >
                {header.mobileLogin}
              </Link>
              <div className="flex justify-center">
                <ThemeToggle />
              </div>
            </motion.div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  )
}
