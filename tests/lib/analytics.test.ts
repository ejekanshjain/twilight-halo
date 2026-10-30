import { afterEach, describe, expect, test } from 'bun:test'
import { readdirSync } from 'node:fs'
import path from 'node:path'
import {
  analyticsCookieDomains,
  analyticsCookieNames,
  cleanPageLocation,
  cleanReferrer,
  hasReachedScrollDepth,
  isTrackedPath,
  parseAnalyticsConsent,
  readAnalyticsConsent,
  setAnalyticsPaused,
  startAnalytics,
  trackPageView
} from '~/lib/analytics'
import {
  ANALYTICS_CONSENT_COOKIE_NAME,
  ANALYTICS_EVENTS,
  ANALYTICS_SCROLL_DEPTH_PERCENT
} from '~/lib/constants'
import { siteConfig } from '~/lib/siteConfig'

const ORIGIN = siteConfig.url
const MEASUREMENT_ID = 'G-TEST123'
const MARKETING_DIR = path.resolve(import.meta.dir, '../../src/app/(marketing)')

describe('parseAnalyticsConsent', () => {
  test('reads a stored choice', () => {
    expect(parseAnalyticsConsent('accepted')).toBe('accepted')
    expect(parseAnalyticsConsent('rejected')).toBe('rejected')
  })

  test('treats a missing or tampered cookie as no choice', () => {
    expect(parseAnalyticsConsent(undefined)).toBeNull()
    expect(parseAnalyticsConsent('')).toBeNull()
    expect(parseAnalyticsConsent('granted')).toBeNull()
  })
})

describe('readAnalyticsConsent', () => {
  test('finds the choice among other cookies', () => {
    expect(
      readAnalyticsConsent(
        `theme=dark; ${ANALYTICS_CONSENT_COOKIE_NAME}=rejected; a=b`
      )
    ).toBe('rejected')
  })

  test('skips a cookie whose name only ends the same way', () => {
    expect(
      readAnalyticsConsent(
        `old_${ANALYTICS_CONSENT_COOKIE_NAME}=x; ${ANALYTICS_CONSENT_COOKIE_NAME}=accepted`
      )
    ).toBe('accepted')
  })
})

describe('isTrackedPath', () => {
  test('tracks every marketing page', () => {
    const routes = readdirSync(MARKETING_DIR, { recursive: true })
      .map(String)
      .filter(file => /^page\.(tsx|mdx)$/.test(path.basename(file)))
      .map(file => `/${path.dirname(file).replace(/^\.$/, '')}`)

    expect(routes).toContain('/')
    expect(routes.filter(route => !isTrackedPath(route))).toEqual([])
  })

  test('tracks docs pages', () => {
    expect(isTrackedPath('/docs')).toBe(true)
    expect(isTrackedPath('/docs/getting-started')).toBe(true)
  })

  test('tracks no page outside the allowed list', () => {
    for (const pathname of [
      '/app',
      '/app/restaurant_abc/orders',
      '/m/the-green-fork/table-1',
      '/admin/restaurants',
      '/login',
      '/profile',
      '/connect',
      '/invite/abc',
      '/product-guide',
      '/brochure',
      '/docsearch',
      '/pricing/extra'
    ]) {
      expect(isTrackedPath(pathname)).toBe(false)
    }
  })
})

describe('cleanPageLocation', () => {
  test('keeps campaign tags and the Google Ads click ID', () => {
    expect(
      cleanPageLocation(
        `${ORIGIN}/pricing?utm_source=mail&utm_campaign=launch&gclid=abc`
      )
    ).toBe(`${ORIGIN}/pricing?utm_source=mail&utm_campaign=launch&gclid=abc`)
  })

  test('drops the dashboard return path from a docs address', () => {
    const from = encodeURIComponent('/app/restaurant_abc/orders?search=Priya')

    expect(cleanPageLocation(`${ORIGIN}/docs/tables?from=${from}`)).toBe(
      `${ORIGIN}/docs/tables`
    )
  })

  test('keeps only allowed parameters when both kinds are present', () => {
    expect(
      cleanPageLocation(`${ORIGIN}/docs?from=%2Fapp%2Fx&utm_medium=email`)
    ).toBe(`${ORIGIN}/docs?utm_medium=email`)
  })

  test('drops the in-page anchor', () => {
    expect(cleanPageLocation(`${ORIGIN}/#features`)).toBe(`${ORIGIN}/`)
  })
})

describe('cleanReferrer', () => {
  test('reduces an address on this site to the bare origin', () => {
    expect(
      cleanReferrer(`${ORIGIN}/app/restaurant_abc/orders?search=Priya`, ORIGIN)
    ).toBe(ORIGIN)
  })

  test('keeps an outside referrer so traffic sources stay correct', () => {
    expect(cleanReferrer('https://www.google.com/', ORIGIN)).toBe(
      'https://www.google.com/'
    )
  })

  test('does not treat a lookalike domain as this site', () => {
    expect(cleanReferrer(`${ORIGIN}.evil.test/page`, ORIGIN)).toBe(
      `${ORIGIN}.evil.test/page`
    )
  })

  test('returns nothing for a direct visit or an unreadable referrer', () => {
    expect(cleanReferrer('', ORIGIN)).toBe('')
    expect(cleanReferrer('not a url', ORIGIN)).toBe('')
  })
})

describe('trackPageView', () => {
  const browser = globalThis as unknown as Record<string, unknown>

  /** Stands in for the browser at an address and records calls to Google. */
  function visit(pathname: string) {
    const sent: unknown[][] = []

    browser.document = { title: 'Page' }
    browser.window = {
      location: new URL(`${ORIGIN}${pathname}`),
      gtag: (...args: unknown[]) => sent.push(args)
    }

    return sent
  }

  afterEach(() => {
    delete browser.window
    delete browser.document
  })

  test('reports a tracked page', () => {
    const sent = visit('/pricing')

    trackPageView()

    expect(sent.at(-1)).toEqual(['event', ANALYTICS_EVENTS.pageView, undefined])
  })

  test('sets the cleaned address before reporting', () => {
    const sent = visit('/docs/tables?from=%2Fapp%2Frestaurant_abc')

    trackPageView()

    expect(sent[0]).toEqual([
      'set',
      { page_location: `${ORIGIN}/docs/tables`, page_title: 'Page' }
    ])
  })

  test('sends nothing once the Back button has reached the dashboard', () => {
    const sent = visit('/app/restaurant_abc/orders')

    trackPageView()

    expect(sent).toEqual([])
  })
})

describe('browser setup', () => {
  const browser = globalThis as unknown as Record<string, any>

  afterEach(() => {
    delete browser.window
    delete browser.document
  })

  test('denies advertising first and turns off the automatic page view', () => {
    browser.document = {
      title: 'Page',
      referrer: `${ORIGIN}/app/restaurant_abc/orders`
    }
    browser.window = { location: new URL(`${ORIGIN}/docs?from=%2Fapp%2Fx`) }

    startAnalytics(MEASUREMENT_ID)

    const calls = browser.window.dataLayer.map((args: IArguments) => [...args])

    expect(calls[0]).toEqual([
      'consent',
      'default',
      {
        ad_storage: 'denied',
        ad_user_data: 'denied',
        ad_personalization: 'denied',
        analytics_storage: 'granted'
      }
    ])
    expect(calls).toContainEqual([
      'set',
      { page_location: `${ORIGIN}/docs`, page_title: 'Page' }
    ])
    expect(calls).toContainEqual(['set', { page_referrer: ORIGIN }])
    expect(calls.at(-1)).toEqual([
      'config',
      MEASUREMENT_ID,
      {
        send_page_view: false,
        allow_google_signals: false,
        allow_ad_personalization_signals: false
      }
    ])
  })

  test("sets Google's off switch for the measurement ID", () => {
    browser.window = {}

    setAnalyticsPaused(MEASUREMENT_ID, true)

    expect(browser.window[`ga-disable-${MEASUREMENT_ID}`]).toBe(true)
  })

  test('counts a scroll only at the configured depth', () => {
    const height = 1000
    const depthBottom = (ANALYTICS_SCROLL_DEPTH_PERCENT / 100) * height

    browser.document = { documentElement: { scrollHeight: height } }
    browser.window = { innerHeight: 400, scrollY: depthBottom - 401 }
    expect(hasReachedScrollDepth()).toBe(false)

    browser.window.scrollY = depthBottom - 400
    expect(hasReachedScrollDepth()).toBe(true)
  })
})

describe('analytics cookie cleanup', () => {
  test('names both Google Analytics cookies for a measurement ID', () => {
    expect(analyticsCookieNames(MEASUREMENT_ID)).toEqual(['_ga', '_ga_TEST123'])
  })

  test('covers the parent domain Google sets its cookies on', () => {
    expect(analyticsCookieDomains('www.grubbitt.com')).toEqual([
      'www.grubbitt.com',
      'grubbitt.com'
    ])
  })

  test('stops at the host for a single-label name', () => {
    expect(analyticsCookieDomains('localhost')).toEqual(['localhost'])
  })
})
