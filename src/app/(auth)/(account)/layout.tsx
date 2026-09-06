import { ArrowLeft } from 'lucide-react'
import { headers } from 'next/headers'
import Image from 'next/image'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { NuqsAdapter } from 'nuqs/adapters/next/app'
import { ImpersonationBanner } from '~/components/impersonation-banner'
import { SiteFooter } from '~/components/site-footer'
import { Button } from '~/components/ui/button'
import { UserMenu } from '~/components/user-menu'
import { getAuthSession } from '~/lib/auth'
import { sanitizeCallbackUrl } from '~/lib/callback-url'
import { siteConfig } from '~/lib/siteConfig'

export default async function AccountLayout({
  children
}: {
  children: React.ReactNode
}) {
  const authSession = await getAuthSession()

  if (!authSession) {
    const headerStore = await headers()
    const callbackUrl =
      sanitizeCallbackUrl(headerStore.get('x-pathname') ?? undefined) ??
      '/profile'
    redirect(`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`)
  }

  return (
    <NuqsAdapter>
      <div className="flex min-h-screen flex-col">
        {authSession.session.impersonatedBy ? <ImpersonationBanner /> : null}
        <header className="bg-background sticky top-0 z-50 flex h-14 shrink-0 items-center gap-2 border-b px-4">
          <Link href="/" className="flex shrink-0 items-center">
            <Image
              src={siteConfig.logo}
              alt={siteConfig.name}
              width={240}
              height={72}
              className="h-10 w-auto object-contain dark:hidden"
              priority
            />
            <Image
              src={siteConfig.logoDark}
              alt={siteConfig.name}
              width={240}
              height={72}
              className="hidden h-10 w-auto object-contain dark:block"
              priority
            />
          </Link>

          <div className="flex flex-1 items-center justify-end gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link href="/app">
                <ArrowLeft className="size-4" />
                Back to app
              </Link>
            </Button>
            <UserMenu user={authSession.user} />
          </div>
        </header>

        <main className="flex-1">{children}</main>

        <SiteFooter name={siteConfig.name} />
      </div>
    </NuqsAdapter>
  )
}
