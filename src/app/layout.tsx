/**
 * @fileoverview Root HTML Layout Component
 *
 * Provides the foundational layout structure for the entire application.
 * Wraps all pages and is responsible for:
 * - Setting up HTML document structure
 * - Configuring theme provider and dark mode
 * - Setting up providers for state management (React Query)
 * - Initializing toast notifications (Sonner)
 * - Loading debug utilities (screen size indicator in dev)
 * - Applying global CSS and font variables
 *
 * **Providers Configured:**
 * - ReactQueryProvider: TanStack Query for async state
 * - ThemeProvider: Dark mode toggle and theme persistence
 * - Toaster: Sonner toast notifications
 * - Loader: Global loading indicator
 *
 * @module app/layout
 */

import type { Metadata, Viewport } from 'next'
import { Loader } from '~/components/loader'
import { ReactQueryProvider } from '~/components/react-query-provider'
import { ScreenSize } from '~/components/screen-size'
import { ThemeProvider } from '~/components/theme-provider'
import { Toaster } from '~/components/ui/sonner'
import { TooltipProvider } from '~/components/ui/tooltip'
import { env } from '~/env'
import { siteConfig } from '~/lib/siteConfig'
import { DARK_DEFAULTS, LIGHT_DEFAULTS } from '~/lib/theme'
import { geistMono, geistSans } from './fonts'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(env.BETTER_AUTH_URL),
  title: {
    default: siteConfig.name,
    template: `%s | ${siteConfig.name}`
  },
  description: siteConfig.description,
  applicationName: siteConfig.name,
  openGraph: {
    type: 'website',
    locale: 'en_US',
    siteName: siteConfig.name,
    description: siteConfig.description
  },
  twitter: {
    card: 'summary_large_image',
    description: siteConfig.description
  }
}

export const viewport: Viewport = {
  themeColor: [
    {
      media: '(prefers-color-scheme: light)',
      color: LIGHT_DEFAULTS.background
    },
    { media: '(prefers-color-scheme: dark)', color: DARK_DEFAULTS.background }
  ]
}

/**
 * Root Layout Component
 *
 * Wraps the entire application with necessary providers and global setup.
 * Sets up HTML structure, theme system, and initializes all global context providers.
 *
 * @param {Object} props - Layout props
 * @param {React.ReactNode} props.children - All page and layout content
 * @returns {JSX.Element} Complete HTML document with all providers
 */
export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable}`}
    >
      <body>
        <ReactQueryProvider>
          <ThemeProvider>
            <TooltipProvider>
              <Loader />
              {children}
              {env.APP_ENV === 'development' ? <ScreenSize /> : null}
              <Toaster />
            </TooltipProvider>
          </ThemeProvider>
        </ReactQueryProvider>
      </body>
    </html>
  )
}

/** Forces dynamic rendering: Next.js re-renders this page on every request. */
export const dynamic = 'force-dynamic'
