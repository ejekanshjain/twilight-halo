'use client'

import Link from 'next/link'
import { useDocsFromParam } from '~/lib/docs-href'

/**
 * Render a docs-side link to a restaurant-specific app page.
 *
 * Only appears when the user navigated to docs from `/app/:restaurantId`,
 * so the link can target the restaurant they were viewing.
 */
export function DocsRestaurantLink({
  href,
  children,
  label
}: {
  /** Template path containing `[restaurantId]`, e.g. `/app/[restaurantId]/dashboard`. */
  href: string
  children: React.ReactNode
  label?: string
}) {
  const { restaurantId } = useDocsFromParam()

  if (!restaurantId) {
    return null
  }

  return (
    <Link
      href={href.replace('[restaurantId]', restaurantId)}
      aria-label={label}
      className="text-primary underline-offset-4 hover:underline"
      target="_blank"
    >
      {children}
    </Link>
  )
}
