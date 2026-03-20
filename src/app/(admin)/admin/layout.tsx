import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import { AdminHeader } from '~/components/admin-header'
import { AdminSidebar } from '~/components/admin-sidebar'
import { SidebarInset, SidebarProvider } from '~/components/ui/sidebar'
import { TooltipProvider } from '~/components/ui/tooltip'
import { getAuthSession } from '~/lib/auth'
import { siteConfig } from '~/lib/siteConfig'

export default async function Layout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  const session = await getAuthSession()

  if (!session?.isAdmin) return notFound()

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
            {/* Top header with user menu */}
            <AdminHeader
              user={{
                name: session.user?.name,
                email: session.user?.email,
                image: session.user?.image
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
