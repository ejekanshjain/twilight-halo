/**
 * Marketing header component for public pages.
 * Displays branding, navigation links, theme toggle, and login button.
 * Sticky header that stays visible during page scroll.
 */

import Link from 'next/link'
import { ThemeToggle } from '~/components/theme-toggle'
import { Button } from '~/components/ui/button'
import { siteConfig } from '~/lib/siteConfig'

/**
 * Marketing Header Component
 *
 * Sticky navigation header for marketing pages.
 * Includes logo/brand name, navigation links, theme toggle, and CTA button.
 *
 * **Navigation Items:**
 * - Contact Us link
 * - Theme toggle (light/dark mode)
 * - Get Started button (links to login)
 *
 * @returns {JSX.Element} Sticky header with navigation
 */
export function MarketingHeader() {
  return (
    <header className="bg-background/95 supports-backdrop-filter:bg-background/60 sticky top-0 z-50 w-full border-b backdrop-blur">
      <div className="container mx-auto flex h-14 items-center justify-between">
        <Link
          href="/"
          className="flex items-center gap-2 font-bold tracking-tight"
        >
          <span className="text-xl">{siteConfig.name}</span>
        </Link>
        <nav className="flex items-center gap-4">
          <Link
            href="/contact-us"
            className="text-sm font-medium underline-offset-4 hover:underline"
          >
            Contact
          </Link>
          <ThemeToggle />
          <Button asChild>
            <Link href="/login">Get Started</Link>
          </Button>
        </nav>
      </div>
    </header>
  )
}
