'use client'

import { usePathname, useSearchParams } from 'next/navigation'
import { sanitizeAppReturnPath } from './callback-url'

/**
 * Build a `/docs` link that carries the current app path as `?from=`.
 *
 * Use this from app pages when linking to the documentation so the docs
 * back button can return the user to where they came from.
 */
export function useDocsFromHref(): string {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const query = searchParams?.toString() ?? ''
  const currentPath = query ? `${pathname}?${query}` : pathname

  return `/docs?from=${encodeURIComponent(currentPath)}`
}

/**
 * Read and preserve the `?from=` return path while navigating inside docs.
 *
 * Returns the validated app path from the query string and a helper that
 * appends it to another docs href when present.
 */
export function useDocsFromParam(): {
  returnPath: string | null
  restaurantId: string | null
  buildHref: (href: string) => string
} {
  const searchParams = useSearchParams()
  const returnPath = sanitizeAppReturnPath(searchParams?.get('from') ?? null)
  const restaurantId = returnPath?.match(/\/app\/([^/]+)/)?.[1] ?? null

  return {
    returnPath,
    restaurantId,
    buildHref: (href: string) =>
      returnPath ? `${href}?from=${encodeURIComponent(returnPath)}` : href
  }
}
