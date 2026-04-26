import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import { ErrorDisplay } from '~/components/error'
import { ImpersonationBanner } from '~/components/impersonation-banner'
import { SidebarInset, SidebarProvider } from '~/components/ui/sidebar'
import { TooltipProvider } from '~/components/ui/tooltip'
import { getAuthSession } from '~/lib/auth'
import { AppSidebar } from '../../../components/app-sidebar'
import { getRestaurantsCached } from '../actions/restaurants'
import { AppHeader } from './components/app-header'

export default async function AppLayout({
  children
}: {
  children: React.ReactNode
}) {
  const authSession = await getAuthSession()

  if (!authSession) {
    return notFound()
  }

  const restaurants = await getRestaurantsCached()

  if (!restaurants.data) {
    return (
      <ErrorDisplay
        title="Something went wrong"
        message="We couldn't load your restaurants. Please try again."
        link={{ href: '/app', text: 'Retry' }}
      />
    )
  }

  const cookieStore = await cookies()
  const sidebarStateCookie = cookieStore.get('sidebar_state')?.value
  const defaultOpen = sidebarStateCookie !== 'false'

  return (
    <TooltipProvider>
      <NuqsAdapter>
        <SidebarProvider defaultOpen={defaultOpen}>
          <AppSidebar restaurants={restaurants.data} />
          <SidebarInset>
            {authSession.session.impersonatedBy ? (
              <ImpersonationBanner />
            ) : null}
            <AppHeader user={authSession.user} restaurants={restaurants.data} />
            <div className="flex flex-1 flex-col gap-4 p-4">{children}</div>
          </SidebarInset>
        </SidebarProvider>
      </NuqsAdapter>
    </TooltipProvider>
  )
}
