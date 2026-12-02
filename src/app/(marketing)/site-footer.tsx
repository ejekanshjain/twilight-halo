import Link from 'next/link'
import { CookieSettingsButton } from '~/components/analytics/cookie-settings-button'
import { siteConfig } from '~/lib/siteConfig'

export function SiteFooter({ name }: { name: string }) {
  const { footer, productGuide, brochure } = siteConfig.marketing

  return (
    <footer className="border-border border-t">
      <div className="text-muted-foreground container flex flex-col items-center justify-between gap-4 py-6 text-sm sm:flex-row">
        <p>
          &copy; {new Date().getUTCFullYear()} {name}. {footer.copyright}
        </p>
        <div className="flex flex-wrap justify-center gap-4">
          {[productGuide, brochure].map(file => (
            <a
              key={file.href}
              href={file.href}
              download={file.fileName}
              className="hover:text-foreground focus-visible:ring-ring/50 rounded-sm focus-visible:ring-3 focus-visible:outline-none"
            >
              {file.label}
            </a>
          ))}
          <nav aria-label={footer.legalNav} className="flex gap-4">
            <Link
              href="/terms"
              className="hover:text-foreground focus-visible:ring-ring/50 rounded-sm focus-visible:ring-3 focus-visible:outline-none"
            >
              {footer.terms}
            </Link>
            <Link
              href="/privacy"
              className="hover:text-foreground focus-visible:ring-ring/50 rounded-sm focus-visible:ring-3 focus-visible:outline-none"
            >
              {footer.privacy}
            </Link>
            <CookieSettingsButton className="hover:text-foreground focus-visible:ring-ring/50 rounded-sm focus-visible:ring-3 focus-visible:outline-none" />
          </nav>
          <a
            href={siteConfig.sourceCode.href}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-foreground focus-visible:ring-ring/50 rounded-sm focus-visible:ring-3 focus-visible:outline-none"
          >
            {siteConfig.sourceCode.label}
          </a>
        </div>
      </div>
    </footer>
  )
}
