/**
 * @fileoverview App layout for authenticated users.
 *
 * Provides the main application wrapper for all authenticated pages.
 * Requires authentication - redirects anonymous users.
 *
 * **Features:**
 * - Authentication check
 * - URL state management (NuqsAdapter for query params)
 * - Tooltip provider for UI tooltips
 *
 * @module app/(app)/app/layout
 */

import { notFound, redirect } from 'next/navigation'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import { ImpersonationBanner } from '~/components/impersonation-banner'
import { TooltipProvider } from '~/components/ui/tooltip'
import { getAuthSession } from '~/lib/auth'

/**
 * App Layout Component
 *
 * Wraps the authenticated app with providers and auth checks.
 * Returns 404 if user is not authenticated.
 *
 * @param {Object} props - Layout props
 * @param {React.ReactNode} props.children - Page content
 * @returns {JSX.Element} App layout with providers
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

  if (authSession.isAdmin) {
    return redirect('/admin')
  }

  return (
    <TooltipProvider>
      <NuqsAdapter>
        <div className="flex min-h-screen flex-col">
          {authSession.session.impersonatedBy ? <ImpersonationBanner /> : null}
          <main className="flex-1">{children}</main>
        </div>
      </NuqsAdapter>
    </TooltipProvider>
  )
}
