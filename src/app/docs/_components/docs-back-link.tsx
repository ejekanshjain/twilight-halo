'use client'

import { ArrowLeft } from 'lucide-react'
import Link from 'next/link'
import { Button } from '~/components/ui/button'
import { useDocsFromParam } from '~/lib/docs-href'

export function DocsBackLink({
  isAuthenticated,
  fallbackHref,
  fallbackLabel
}: {
  isAuthenticated: boolean
  fallbackHref: string
  fallbackLabel: string
}) {
  const { returnPath } = useDocsFromParam()
  const href = isAuthenticated && returnPath ? returnPath : fallbackHref

  return (
    <Button
      asChild
      variant="ghost"
      size="sm"
      aria-label={`Back to ${fallbackLabel}`}
    >
      <Link href={href}>
        <ArrowLeft className="size-4" aria-hidden="true" />
        <span className="hidden sm:inline">{fallbackLabel}</span>
      </Link>
    </Button>
  )
}
