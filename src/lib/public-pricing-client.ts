/**
 * Client-safe pricing types and helpers.
 * Server fetch lives in `~/lib/public-pricing` (server-only).
 */

export type PublicPlanPrice = {
  id: string
  currencyCode: string
  cycle: string
  displayAmount: string
}

type PublicPlanFeatureValue = boolean | number

export type PublicPlan = {
  id: string
  name: string
  description: string | null
  popular: boolean
  features: Record<string, PublicPlanFeatureValue>
  prices: PublicPlanPrice[]
}

export function getFeatureLabel(featureKey: string): string {
  return featureKey
    .split('_')
    .slice(1)
    .map(word =>
      word.length <= 2
        ? word.toUpperCase()
        : `${word.charAt(0).toUpperCase()}${word.slice(1)}`
    )
    .join(' ')
}
