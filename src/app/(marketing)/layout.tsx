/**
 * @fileoverview Marketing site layout for public-facing pages.
 *
 * Provides consistent layout structure for marketing pages including:
 * - Header with navigation and branding
 * - Main content area
 * - Footer with company information
 *
 * This layout applies to all public pages like home, pricing, and contact.
 *
 * @module app/(marketing)/layout
 */

import { SiteFooter } from '~/components/site-footer'
import { siteConfig } from '~/lib/siteConfig'
import { MarketingHeader } from './header'

/**
 * Marketing Layout Component
 *
 * Wraps public marketing pages with header, footer, and main content area.
 *
 * @param {Object} props - Layout props
 * @param {React.ReactNode} props.children - Page content
 * @returns {JSX.Element} Marketing page layout wrapper
 */
export default async function Layout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <div className="flex min-h-screen flex-col">
      <MarketingHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter name={siteConfig.name} />
    </div>
  )
}
