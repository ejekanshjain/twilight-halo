'use client'

import { usePathname } from 'next/navigation'
import Script from 'next/script'
import { createContext, use, useEffect, useState } from 'react'
import {
  type AnalyticsConsent,
  deleteAnalyticsCookies,
  hasReachedScrollDepth,
  isTrackedPath,
  readAnalyticsConsent,
  saveAnalyticsConsent,
  setAnalyticsPaused,
  startAnalytics,
  trackAnalyticsEvent,
  trackPageView
} from '~/lib/analytics'
import {
  ANALYTICS_CONSENT_COOKIE_NAME,
  ANALYTICS_EVENTS,
  ANALYTICS_PAGE_VIEW_DELAY_MS,
  ANALYTICS_SCROLL_DEPTH_PERCENT
} from '~/lib/constants'
import { ConsentBar } from './consent-bar'

const CookieSettingsContext = createContext<(() => void) | null>(null)

/** Returns the action that reopens the consent bar, if analytics is set up. */
export function useCookieSettings() {
  return use(CookieSettingsContext)
}

/** Sends one scroll event per page once the visitor nears the end. */
function watchScrollDepth() {
  const onScroll = () => {
    if (!hasReachedScrollDepth()) return

    trackAnalyticsEvent(ANALYTICS_EVENTS.scroll, {
      percent_scrolled: ANALYTICS_SCROLL_DEPTH_PERCENT
    })
    window.removeEventListener('scroll', onScroll)
  }

  window.addEventListener('scroll', onScroll, { passive: true })
  return () => window.removeEventListener('scroll', onScroll)
}

/** Sends a download event for any download link on the page. */
function onDownloadClick(event: MouseEvent) {
  if (!(event.target instanceof Element)) return

  const link = event.target.closest<HTMLAnchorElement>('a[download]')
  if (!link) return

  trackAnalyticsEvent(ANALYTICS_EVENTS.fileDownload, {
    file_name: link.download,
    file_extension: link.pathname.split('.').pop() ?? '',
    link_url: link.href
  })
}

/**
 * Loads Google Analytics after a visitor accepts and sends the page-level
 * events. It wraps the whole app because Google's script keeps running after
 * client-side navigation to an untracked page.
 */
export function AnalyticsProvider({
  measurementId,
  initialConsent,
  children
}: Readonly<{
  measurementId: string
  initialConsent: AnalyticsConsent | null
  children: React.ReactNode
}>) {
  const pathname = usePathname()
  const [consent, setConsent] = useState(initialConsent)
  const [settingsOpen, setSettingsOpen] = useState(false)

  const tracked = isTrackedPath(pathname)
  const active = tracked && consent === 'accepted'

  useEffect(() => {
    setAnalyticsPaused(measurementId, !active)
  }, [active, measurementId])

  // Also clears cookies left behind when a stored choice expires
  useEffect(() => {
    if (consent !== 'accepted') deleteAnalyticsCookies(measurementId)
  }, [consent, measurementId])

  // Applies a choice made in another tab, or while this page sat in the
  // browser's back-forward cache
  useEffect(() => {
    // A browser that blocks cookies stores nothing, so keep the current choice
    const syncConsent = () => {
      const stored = readAnalyticsConsent(document.cookie)
      if (stored) setConsent(stored)
    }

    const channel = new BroadcastChannel(ANALYTICS_CONSENT_COOKIE_NAME)

    channel.addEventListener('message', syncConsent)
    window.addEventListener('pageshow', syncConsent)

    return () => {
      channel.close()
      window.removeEventListener('pageshow', syncConsent)
    }
  }, [])

  useEffect(() => {
    if (!active) return

    startAnalytics(measurementId)
    let stopWatchingScroll: (() => void) | undefined

    const timer = setTimeout(() => {
      trackPageView()
      stopWatchingScroll = watchScrollDepth()
    }, ANALYTICS_PAGE_VIEW_DELAY_MS)

    return () => {
      clearTimeout(timer)
      stopWatchingScroll?.()
    }
  }, [active, measurementId, pathname])

  useEffect(() => {
    if (!active) return

    document.addEventListener('click', onDownloadClick)
    return () => document.removeEventListener('click', onDownloadClick)
  }, [active])

  const saveChoice = (choice: AnalyticsConsent) => {
    saveAnalyticsConsent(choice)
    setSettingsOpen(false)

    // Pausing stops Google's exit event, which would rewrite its cookies.
    // Reloading removes its script, and the cookies go on the next load.
    if (choice === 'rejected' && consent === 'accepted') {
      setAnalyticsPaused(measurementId, true)
      return window.location.reload()
    }

    setConsent(choice)
  }

  return (
    <CookieSettingsContext value={() => setSettingsOpen(true)}>
      {children}
      {active ? (
        <Script
          src={`https://www.googletagmanager.com/gtag/js?id=${measurementId}`}
        />
      ) : null}
      {tracked && (consent === null || settingsOpen) ? (
        <ConsentBar
          consent={consent}
          focused={settingsOpen}
          onChoose={saveChoice}
        />
      ) : null}
    </CookieSettingsContext>
  )
}
