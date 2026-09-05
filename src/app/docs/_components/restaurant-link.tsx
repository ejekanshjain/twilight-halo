'use client'

import { ExternalLink } from 'lucide-react'
import Link from 'next/link'
import { useDocsFromParam } from '~/lib/docs-href'

/**
 * Link from a docs page to the matching page inside the reader's restaurant.
 *
 * The link opens in a new tab and targets the restaurant the reader came from.
 * When the reader opened the docs without a restaurant context, the children
 * render as plain text so the sentence still reads correctly.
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
    return <span className="text-foreground font-medium">{children}</span>
  }

  return (
    <Link
      href={href.replace('[restaurantId]', restaurantId)}
      aria-label={label}
      className="text-primary inline-flex items-center gap-1 font-medium underline-offset-4 hover:underline"
      target="_blank"
    >
      {children}
      <ExternalLink className="size-3" aria-hidden="true" />
    </Link>
  )
}
