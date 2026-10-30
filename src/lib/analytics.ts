/**
 * @fileoverview Google Analytics helpers for the marketing and docs pages.
 *
 * Nothing reaches Google until a visitor accepts. The site sends every event
 * itself, which relies on Enhanced measurement staying off in the Google
 * Analytics property. The page rules below decide what those events may
 * contain. Safe to import from client and server modules: browser globals are
 * read only inside the functions that run in the browser.
 *
 * @module lib/analytics
 */

import {
  ANALYTICS_ALLOWED_QUERY_PARAMS,
  ANALYTICS_CONSENT_COOKIE_MAX_AGE,
  ANALYTICS_CONSENT_COOKIE_NAME,
  ANALYTICS_EVENTS,
  ANALYTICS_SCROLL_DEPTH_PERCENT,
  ANALYTICS_TRACKED_PATHS,
  ANALYTICS_TRACKED_SECTIONS
} from './constants'

export type AnalyticsConsent = 'accepted' | 'rejected'

type AnalyticsEvent = (typeof ANALYTICS_EVENTS)[keyof typeof ANALYTICS_EVENTS]

declare global {
  interface Window {
    dataLayer?: unknown[]
    gtag?: (...args: unknown[]) => void
  }
}

/** Reads a stored choice. A missing or tampered value counts as no choice. */
export function parseAnalyticsConsent(
  value: string | undefined
): AnalyticsConsent | null {
  return value === 'accepted' || value === 'rejected' ? value : null
}

/** Reads a stored choice from a browser cookie string. */
export function readAnalyticsConsent(cookies: string) {
  const prefix = `${ANALYTICS_CONSENT_COOKIE_NAME}=`
  const cookie = cookies.split('; ').find(item => item.startsWith(prefix))

  return parseAnalyticsConsent(cookie?.slice(prefix.length))
}

/** Reports whether Google Analytics may run on a page. */
export function isTrackedPath(pathname: string) {
  return (
    ANALYTICS_TRACKED_PATHS.some(path => path === pathname) ||
    ANALYTICS_TRACKED_SECTIONS.some(
      section => pathname === section || pathname.startsWith(`${section}/`)
    )
  )
}

/**
 * Builds the address sent to Google. Docs addresses opened from the dashboard
 * include the restaurant and its filters in `from`, so this keeps only known
 * campaign parameters.
 */
export function cleanPageLocation(href: string) {
  const url = new URL(href)
  const kept = new URLSearchParams()

  for (const [key, value] of url.searchParams) {
    if (ANALYTICS_ALLOWED_QUERY_PARAMS.some(param => param === key)) {
      kept.append(key, value)
    }
  }

  const query = kept.toString()
  return `${url.origin}${url.pathname}${query ? `?${query}` : ''}`
}

/**
 * Builds the referrer sent to Google. Any address on this site becomes the
 * bare origin, because a visitor can arrive from a dashboard page.
 */
export function cleanReferrer(referrer: string, origin: string) {
  if (!URL.canParse(referrer)) return ''
  return new URL(referrer).origin === origin ? origin : referrer
}

/** Lists the cookies Google Analytics sets for a measurement ID. */
export function analyticsCookieNames(measurementId: string) {
  return ['_ga', `_ga_${measurementId.replace(/^G-/, '')}`]
}

/** Lists the domains those cookies may use, from the host upwards. */
export function analyticsCookieDomains(hostname: string) {
  const labels = hostname.split('.')
  const lastStart = Math.max(labels.length - 2, 0)

  return labels
    .slice(0, lastStart + 1)
    .map((_, index) => labels.slice(index).join('.'))
}

/** Remembers a visitor's choice and posts it to their other open tabs. */
export function saveAnalyticsConsent(consent: AnalyticsConsent) {
  const secure = window.location.protocol === 'https:' ? '; secure' : ''
  document.cookie = `${ANALYTICS_CONSENT_COOKIE_NAME}=${consent}; path=/; max-age=${ANALYTICS_CONSENT_COOKIE_MAX_AGE}; samesite=lax${secure}`

  const channel = new BroadcastChannel(ANALYTICS_CONSENT_COOKIE_NAME)
  channel.postMessage(consent)
  channel.close()
}

/** Deletes Google's cookies from every domain they may use. */
export function deleteAnalyticsCookies(measurementId: string) {
  const expired = 'path=/; max-age=0'

  for (const name of analyticsCookieNames(measurementId)) {
    document.cookie = `${name}=; ${expired}`
    for (const domain of analyticsCookieDomains(window.location.hostname)) {
      document.cookie = `${name}=; ${expired}; domain=${domain}`
    }
  }
}

/** Sets the address and title that every following event reports. */
function setPageDetails() {
  window.gtag?.('set', {
    page_location: cleanPageLocation(window.location.href),
    page_title: document.title
  })
}

/**
 * Queues Google's setup, once per page load. Call before Google's script
 * runs or after: the script reads the queue either way.
 */
export function startAnalytics(measurementId: string) {
  if (window.gtag) return

  window.dataLayer = window.dataLayer ?? []
  window.gtag = function gtag() {
    // Google's script reads the arguments object, not an array of them
    // eslint-disable-next-line prefer-rest-params
    window.dataLayer?.push(arguments)
  }

  window.gtag('consent', 'default', {
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    analytics_storage: 'granted'
  })
  window.gtag('js', new Date())
  setPageDetails()

  const referrer = cleanReferrer(document.referrer, window.location.origin)
  if (referrer) window.gtag('set', { page_referrer: referrer })

  window.gtag('config', measurementId, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false
  })
}

/** Google's own off switch: it drops every event while this is set. */
export function setAnalyticsPaused(measurementId: string, paused: boolean) {
  Object.assign(window, { [`ga-disable-${measurementId}`]: paused })
}

/** Sends one event. Does nothing unless the visitor accepted analytics. */
export function trackAnalyticsEvent(
  name: AnalyticsEvent,
  params?: Record<string, string | number>
) {
  window.gtag?.('event', name, params)
}

/**
 * Sends a page view for the page now on screen. The Back button changes the
 * address before React updates, so check the address itself.
 */
export function trackPageView() {
  if (!isTrackedPath(window.location.pathname)) return

  setPageDetails()
  trackAnalyticsEvent(ANALYTICS_EVENTS.pageView)
}

/** Reports whether the visitor has scrolled to the depth that counts. */
export function hasReachedScrollDepth() {
  const { scrollHeight } = document.documentElement
  const bottom = window.scrollY + window.innerHeight

  return (bottom / scrollHeight) * 100 >= ANALYTICS_SCROLL_DEPTH_PERCENT
}
