import { siteConfig } from '~/lib/siteConfig'
import { MarketingHeader } from './header'
import { MarketingMotionProvider } from './motion-provider'
import { SiteFooter } from './site-footer'

export default function Layout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <MarketingMotionProvider>
      <div className="bg-background text-foreground flex min-h-screen flex-col">
        <a
          href="#main-content"
          className="bg-background text-foreground focus:ring-ring/50 sr-only focus:not-sr-only focus:absolute focus:top-4 focus:left-4 focus:z-200 focus:rounded-md focus:px-4 focus:py-2 focus:ring-3"
        >
          {siteConfig.marketing.skipToContent}
        </a>
        <MarketingHeader />
        <main
          id="main-content"
          tabIndex={-1}
          className="focus-visible:outline-primary flex-1 overflow-x-hidden pt-(--marketing-header-height) focus-visible:outline-2 focus-visible:-outline-offset-2"
        >
          {children}
        </main>
        <SiteFooter name={siteConfig.name} />
      </div>
    </MarketingMotionProvider>
  )
}
