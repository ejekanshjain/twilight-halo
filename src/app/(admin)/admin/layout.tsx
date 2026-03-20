/**
 * @fileoverview Admin panel main layout component.
 *
 * Provides the complete admin interface structure with:
 * - Authentication/authorization check (admin-only access)
 * - Sidebar navigation with collapsible state persistence
 * - Top header with user menu and search functionality
 * - URL query parameter management via Nuqs adapter
 * - Tooltip provider for UI interactions
 *
 * **Features:**
 * - Enforces admin-only access (redirects non-admins to 404)
 * - Persists sidebar state in HTTP-only cookies
 * - Provides context for all admin sub-pages and routes
 * - Session-aware header with user profile display
 * - Responsive layout with flexible sidebar
 *
 * @module app/(admin)/admin/layout
 */

import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import { AdminHeader } from '~/components/admin-header'
import { AdminSidebar } from '~/components/admin-sidebar'
import { ImpersonationBanner } from '~/components/impersonation-banner'
import { SidebarInset, SidebarProvider } from '~/components/ui/sidebar'
import { TooltipProvider } from '~/components/ui/tooltip'
import { getAuthSession } from '~/lib/auth'
import { siteConfig } from '~/lib/siteConfig'

/**
 * Admin Layout Component
 *
 * Wraps all admin pages with authentication check and complete UI structure.
 * Verifies user has admin privileges and returns 404 if unauthorized.
 * Manages sidebar state persistence and sets up context providers.
 *
 * @param {Object} props - Layout props
 * @param {React.ReactNode} props.children - Admin page content to render in main area
 * @returns {Promise<JSX.Element>} Complete admin layout with sidebar, header, and content area
 */
export default async function Layout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  const authSession = await getAuthSession()

  if (!authSession) {
    return notFound()
  }

  if (!authSession.isAdmin) {
    return redirect('/app')
  }

  // Read the persisted sidebar state from cookies
  const cookieStore = await cookies()
  const sidebarStateCookie = cookieStore.get('sidebar_state')?.value
  const defaultOpen = sidebarStateCookie !== 'false'

  return (
    <TooltipProvider>
      <NuqsAdapter>
        <SidebarProvider defaultOpen={defaultOpen}>
          {/* Left sidebar with navigation */}
          <AdminSidebar companyName={siteConfig.name} />
          <SidebarInset>
            {authSession.session.impersonatedBy ? (
              <ImpersonationBanner />
            ) : null}
            {/* Top header with user menu */}
            <AdminHeader
              user={{
                name: authSession.user?.name,
                email: authSession.user?.email,
                image: authSession.user?.image
              }}
            />
            {/* Main content area for admin pages */}
            <div className="flex flex-1 flex-col gap-4 p-4">{children}</div>
          </SidebarInset>
        </SidebarProvider>
      </NuqsAdapter>
    </TooltipProvider>
  )
}
