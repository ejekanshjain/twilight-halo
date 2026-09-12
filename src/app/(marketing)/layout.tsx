import { JsonLd } from '~/components/json-ld'
import { env } from '~/env'
import { siteConfig } from '~/lib/siteConfig'
import { MarketingHeader } from './header'
import { MarketingMotionProvider } from './motion-provider'
import { SiteFooter } from './site-footer'

function marketingJsonLd() {
  const url = env.BETTER_AUTH_URL
  const logoUrl = new URL(siteConfig.logoEmail, url).toString()

  const organization = {
    '@type': 'Organization',
    '@id': `${url}/#organization`,
    name: siteConfig.name,
    url,
    logo: logoUrl,
    email: siteConfig.contact.email
  }

  const website = {
    '@type': 'WebSite',
    '@id': `${url}/#website`,
    name: siteConfig.name,
    url,
    description: siteConfig.description,
    publisher: { '@id': `${url}/#organization` }
  }

  const software = {
    '@type': 'SoftwareApplication',
    name: siteConfig.name,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Web',
    description: siteConfig.description,
    url,
    offers: {
      '@type': 'Offer',
      url: `${url}/pricing`
    }
  }

  return {
    '@context': 'https://schema.org',
    '@graph': [organization, website, software]
  }
}

export default function Layout({
  children
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <MarketingMotionProvider>
      <JsonLd data={marketingJsonLd()} />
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
