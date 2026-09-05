import { cookies } from 'next/headers'
import { SidebarInset, SidebarProvider } from '~/components/ui/sidebar'
import { getAuthSession } from '~/lib/auth'
import { DocsHeader } from './_components/docs-header'
import { DocsPager } from './_components/docs-pager'
import { DocsSidebar } from './_components/docs-sidebar'

export default async function DocsLayout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  const authSession = await getAuthSession()
  const cookieStore = await cookies()
  const defaultOpen = cookieStore.get('sidebar_state')?.value !== 'false'

  return (
    <SidebarProvider defaultOpen={defaultOpen}>
      <DocsSidebar />
      <SidebarInset>
        <DocsHeader isAuthenticated={Boolean(authSession)} />
        <div className="flex flex-1 flex-col gap-4 p-4 sm:p-6">
          <article className="w-full max-w-4xl">
            {children}
            <DocsPager />
          </article>
        </div>
      </SidebarInset>
    </SidebarProvider>
  )
}
