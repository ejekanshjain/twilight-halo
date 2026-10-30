import { cookies } from 'next/headers'
import { env } from '~/env'
import { parseAnalyticsConsent } from '~/lib/analytics'
import { ANALYTICS_CONSENT_COOKIE_NAME } from '~/lib/constants'
import { AnalyticsProvider } from './analytics-provider'

/**
 * Wraps the app with Google Analytics and the consent bar. Without a
 * measurement ID this renders only its children, so nothing loads anywhere.
 * Reading the choice here keeps the bar from flashing on page load.
 */
export async function Analytics({
  children
}: Readonly<{ children: React.ReactNode }>) {
  const measurementId = env.GA_MEASUREMENT_ID
  if (!measurementId) return children

  const cookieStore = await cookies()
  const consent = cookieStore.get(ANALYTICS_CONSENT_COOKIE_NAME)?.value

  return (
    <AnalyticsProvider
      measurementId={measurementId}
      initialConsent={parseAnalyticsConsent(consent)}
    >
      {children}
    </AnalyticsProvider>
  )
}
