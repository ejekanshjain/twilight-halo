'use client'

import { siteConfig } from '~/lib/siteConfig'
import { useCookieSettings } from './analytics-provider'

/** Reopens the consent bar. Renders nothing when analytics is not set up. */
export function CookieSettingsButton({
  className,
  onOpen
}: Readonly<{ className?: string; onOpen?: () => void }>) {
  const openSettings = useCookieSettings()
  if (!openSettings) return null

  return (
    <button
      type="button"
      onClick={() => {
        onOpen?.()
        openSettings()
      }}
      className={className}
    >
      {siteConfig.cookieConsent.settings}
    </button>
  )
}
