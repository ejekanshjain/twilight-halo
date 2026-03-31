import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import { ErrorDisplay } from '~/components/error'
import { ImpersonationBanner } from '~/components/impersonation-banner'
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarRail,
  SidebarTrigger
} from '~/components/ui/sidebar'
import { TooltipProvider } from '~/components/ui/tooltip'
import { getAuthSession } from '~/lib/auth'
import { getRestaurantsCached } from '../actions/restaurants'
import { NavMain } from './components/nav-main'
import { RestaurantSwitcher } from './components/restaurant-switcher'
import { UserMenu } from './components/user-menu'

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
          <Sidebar collapsible="icon">
            <SidebarHeader>
              <RestaurantSwitcher restaurants={restaurants.data} />
            </SidebarHeader>
            <SidebarContent>
              <NavMain />
            </SidebarContent>
            <SidebarRail />
          </Sidebar>
          <SidebarInset>
            {authSession.session.impersonatedBy ? (
              <ImpersonationBanner />
            ) : null}
            <header className="bg-background sticky top-0 flex h-16 shrink-0 items-center justify-between gap-2 border-b px-4">
              <div className="flex items-center gap-2">
                <SidebarTrigger className="-ml-1" />
              </div>
              <UserMenu user={authSession.user} />
            </header>
            <div className="flex flex-1 flex-col gap-4 p-4 md:gap-8 md:p-8">
              {children}
            </div>
          </SidebarInset>
        </SidebarProvider>
      </NuqsAdapter>
    </TooltipProvider>
  )
}
