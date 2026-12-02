import Link from 'next/link'
import { CookieSettingsButton } from '~/components/analytics/cookie-settings-button'
import { siteConfig } from '~/lib/siteConfig'

const linkClassName =
  'hover:text-foreground focus-visible:ring-ring/50 rounded-sm transition-colors focus-visible:ring-3 focus-visible:outline-none'

/** Marketing footer: the copyright line beside one row of links. */
export function SiteFooter({ name }: { name: string }) {
  const { footer } = siteConfig.marketing

  return (
    <footer className="border-border border-t">
      <div className="text-muted-foreground container flex flex-col-reverse items-center justify-between gap-4 py-6 text-sm lg:flex-row">
        <p className="text-center">
          &copy; {new Date().getUTCFullYear()} {name}. {footer.copyright}
        </p>
        <nav
          aria-label={footer.navLabel}
          className="flex flex-wrap justify-center gap-x-6 gap-y-3"
        >
          <Link href="/terms" className={linkClassName}>
            {footer.terms}
          </Link>
          <Link href="/privacy" className={linkClassName}>
            {footer.privacy}
          </Link>
          <CookieSettingsButton className={linkClassName} />
          <a
            href={siteConfig.sourceCode.href}
            target="_blank"
            rel="noopener noreferrer"
            className={linkClassName}
          >
            {siteConfig.sourceCode.label}
          </a>
        </nav>
      </div>
    </footer>
  )
}
