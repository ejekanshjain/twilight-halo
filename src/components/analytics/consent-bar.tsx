'use client'

import Link from 'next/link'
import { useEffect, useRef } from 'react'
import { Button } from '~/components/ui/button'
import type { AnalyticsConsent } from '~/lib/analytics'
import { siteConfig } from '~/lib/siteConfig'

/** Asks for the visitor's analytics choice without blocking the page. */
export function ConsentBar({
  consent,
  focused,
  onChoose
}: Readonly<{
  consent: AnalyticsConsent | null
  focused: boolean
  onChoose: (choice: AnalyticsConsent) => void
}>) {
  const copy = siteConfig.cookieConsent
  const barRef = useRef<HTMLElement>(null)

  // The bar sits after the page content, so take keyboard users straight to it
  useEffect(() => {
    if (focused) barRef.current?.focus()
  }, [focused])

  return (
    <section
      ref={barRef}
      tabIndex={-1}
      aria-label={copy.label}
      className="border-border bg-background fixed inset-x-4 bottom-4 z-50 mx-auto flex max-w-3xl flex-col gap-4 rounded-xl border p-4 shadow-lg outline-none sm:flex-row sm:items-center sm:justify-between"
    >
      <p className="text-muted-foreground text-sm">
        {consent ? copy[consent] : copy.description}{' '}
        <Link
          href="/privacy"
          className="text-foreground underline underline-offset-4"
        >
          {copy.privacy}
        </Link>
      </p>
      <div className="flex shrink-0 gap-2">
        <Button
          variant="outline"
          className="flex-1 sm:flex-none"
          onClick={() => onChoose('rejected')}
        >
          {copy.reject}
        </Button>
        <Button
          variant="outline"
          className="flex-1 sm:flex-none"
          onClick={() => onChoose('accepted')}
        >
          {copy.accept}
        </Button>
      </div>
    </section>
  )
}
