/**
 * @fileoverview Root Layout for the Admin Section
 *
 * This layout wraps all pages under the (admin) route group and provides:
 * - Global providers (React Query, Theme, Tooltip)
 * - Toast notifications for user feedback
 * - Default color theme styling
 * - Development utilities (screen size indicator)
 *
 * This is a simpler admin-focused layout without
 * cart, GTM tracking, or company branding since it's for internal use.
 *
 * @module app/(admin)/layout
 */

import { ThemeProvider } from 'next-themes'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import { geistMono, geistSans } from '~/app/fonts'
import { Loader } from '~/components/loader'
import { ReactQueryProvider } from '~/components/react-query-provider'
import { ScreenSize } from '~/components/screen-size'
import { Toaster } from '~/components/ui/sonner'
import { TooltipProvider } from '~/components/ui/tooltip'
import { env } from '~/env'
import '../themes/default.css'

/**
 * Root Admin Layout Component
 *
 * This is the main layout for all admin/internal pages. It establishes:
 *
 * **Provider Hierarchy:**
 * 1. ReactQueryProvider - For server state management (caching, mutations)
 * 2. ThemeProvider - For light/dark mode switching (system default)
 * 3. TooltipProvider - Enables tooltip functionality across admin UI
 *
 * **Key Features:**
 * - Locked to 'default' color theme for consistent admin experience
 * - Global loading indicator via Loader component
 * - Toast notifications for user feedback via Sonner
 * - Development screen size indicator (development mode only)
 *
 * @param {Object} props - Component props
 * @param {React.ReactNode} props.children - Child pages/components to render
 * @returns {JSX.Element} The complete admin layout with all providers
 */
export default function RootAdminLayout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" suppressHydrationWarning data-color-theme="default">
      <body className={`${geistSans.variable} ${geistMono.variable}`}>
        <NuqsAdapter>
          <ReactQueryProvider>
            <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
              <Loader />
              <TooltipProvider>{children}</TooltipProvider>
              {env.APP_ENV === 'development' ? <ScreenSize /> : null}
              <Toaster />
            </ThemeProvider>
          </ReactQueryProvider>
        </NuqsAdapter>
      </body>
    </html>
  )
}

/** Forces dynamic rendering - page will be re-rendered on each request */
export const dynamic = 'force-dynamic'
