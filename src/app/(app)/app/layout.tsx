import { notFound, redirect } from 'next/navigation'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import { ImpersonationBanner } from '~/components/impersonation-banner'
import { TooltipProvider } from '~/components/ui/tooltip'
import { getAuthSession } from '~/lib/auth'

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
