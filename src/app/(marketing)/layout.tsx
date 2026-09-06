import { SiteFooter } from '~/components/site-footer'
import { siteConfig } from '~/lib/siteConfig'
import { MarketingHeader } from './header'

export default async function Layout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <div className="flex min-h-screen flex-col">
      <MarketingHeader />
      <main className="flex-1 pt-(--marketing-header-height)">{children}</main>
      <SiteFooter name={siteConfig.name} />
    </div>
  )
}
