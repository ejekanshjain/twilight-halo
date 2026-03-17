import { SiteFooter } from '~/components/site-footer'
import { siteConfig } from '~/lib/siteConfig'

export default async function Layout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <div className="flex min-h-screen flex-col space-y-4">
      <main className="flex-1">{children}</main>
      <SiteFooter name={siteConfig.name} />
    </div>
  )
}

/** Forces dynamic rendering - page will be re-rendered on each request */
export const dynamic = 'force-dynamic'
