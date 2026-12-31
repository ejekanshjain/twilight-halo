import type { Metadata } from 'next'
import { cookies, headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import { ErrorDisplay } from '~/components/error'
import { SidebarInset, SidebarProvider } from '~/components/ui/sidebar'
import { getAuthSession } from '~/lib/auth'
import { sanitizeCallbackUrl } from '~/lib/callback-url'
import { privatePageRobots } from '~/lib/seo'
import { siteConfig } from '~/lib/siteConfig'
import { getRestaurantsCached } from '../actions/restaurants'
import { AppHeader } from './_components/app-header'
import { AppKeyboard } from './_components/app-keyboard'
import { AppSidebar } from './_components/app-sidebar'
import { RegisterServiceWorker } from './_components/register-sw'

export const metadata: Metadata = {
  robots: privatePageRobots,
  appleWebApp: {
    capable: true,
    title: siteConfig.name,
    statusBarStyle: 'default'
  }
}

export default async function AppLayout({
  children
}: {
  children: React.ReactNode
}) {
  const authSession = await getAuthSession()

  if (!authSession) {
    const headerStore = await headers()
    const callbackUrl =
      sanitizeCallbackUrl(headerStore.get('x-pathname') ?? undefined) ?? '/app'
    redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`)
  }

  const restaurants = await getRestaurantsCached()

  if (!restaurants.data) {
    return (
      <ErrorDisplay
        title="Something Went Wrong"
        message="We couldn't load your restaurants. Please try again."
        link={{ href: '/app', text: 'Retry' }}
      />
    )
  }

  const cookieStore = await cookies()
  const sidebarStateCookie = cookieStore.get('sidebar_state')?.value
  const defaultOpen = sidebarStateCookie !== 'false'

  return (
    <NuqsAdapter>
      <RegisterServiceWorker />
      <SidebarProvider defaultOpen={defaultOpen}>
        <AppKeyboard restaurants={restaurants.data}>
          <AppSidebar restaurants={restaurants.data} />
          <SidebarInset>
            <AppHeader
              user={authSession.user}
              restaurants={restaurants.data}
              isAdmin={authSession.isAdmin}
              isImpersonating={!!authSession.session.impersonatedBy}
            />
            <div className="flex flex-1 flex-col gap-4 p-4">{children}</div>
          </SidebarInset>
        </AppKeyboard>
      </SidebarProvider>
    </NuqsAdapter>
  )
}
