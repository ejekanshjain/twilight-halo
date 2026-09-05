'use client'

import { ArrowLeft, ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useDocsFromParam } from '~/lib/docs-href'
import { docsNavigation } from '~/lib/docs-navigation'

const pages = docsNavigation.flatMap(section =>
  section.items.map(item => ({ ...item, section: section.title }))
)

/** Previous and next page links, in sidebar order, for the current docs page. */
export function DocsPager() {
  const pathname = usePathname()
  const { buildHref } = useDocsFromParam()
  const index = pages.findIndex(page => page.href === pathname)

  if (index === -1) return null

  const previous = pages[index - 1]
  const next = pages[index + 1]

  return (
    <nav
      aria-label="Previous and next page"
      className="mt-16 grid gap-3 border-t pt-6 sm:grid-cols-2"
    >
      {previous ? (
        <Link
          href={buildHref(previous.href)}
          className="hover:border-primary group flex flex-col gap-1 rounded-lg border p-4 transition-colors"
        >
          <span className="text-muted-foreground flex items-center gap-1 text-xs">
            <ArrowLeft className="size-3" aria-hidden="true" />
            Previous
          </span>
          <span className="font-medium group-hover:underline">
            {previous.title}
          </span>
        </Link>
      ) : (
        <span />
      )}
      {next ? (
        <Link
          href={buildHref(next.href)}
          className="hover:border-primary group flex flex-col gap-1 rounded-lg border p-4 text-right transition-colors"
        >
          <span className="text-muted-foreground flex items-center justify-end gap-1 text-xs">
            Next
            <ArrowRight className="size-3" aria-hidden="true" />
          </span>
          <span className="font-medium group-hover:underline">
            {next.title}
          </span>
        </Link>
      ) : null}
    </nav>
  )
}
