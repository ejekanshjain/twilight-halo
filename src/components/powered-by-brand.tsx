/**
 * @fileoverview Generic "Powered by" brand footer.
 *
 * Shown on the public menu so guests can discover the platform and
 * visit the marketing site. Uses the site's own logo (with a text
 * fallback) and links to the homepage.
 *
 * @module components/powered-by-brand
 */

import Image from 'next/image'
import Link from 'next/link'
import { siteConfig } from '~/lib/siteConfig'

/**
 * Brand attribution footer.
 *
 * @returns {JSX.Element} Branded link with logo or name fallback.
 */
export const PoweredByBrand = () => {
  return (
    <Link
      href="/"
      aria-label={`Visit the ${siteConfig.name} website`}
      className="text-muted-foreground hover:text-foreground group inline-flex items-center gap-2 text-lg transition-colors"
    >
      <span className="text-muted-foreground">Powered by</span>
      {siteConfig.logo ? (
        <Image
          src={siteConfig.logo}
          alt={siteConfig.name}
          width={144}
          height={42}
          className="h-10 w-auto object-contain transition-opacity group-hover:opacity-80"
        />
      ) : (
        <span className="font-medium">{siteConfig.name}</span>
      )}
    </Link>
  )
}
