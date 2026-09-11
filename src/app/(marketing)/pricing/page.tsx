import { Metadata } from 'next'
import { getPublicPlans } from '~/lib/public-pricing'
import { siteConfig } from '~/lib/siteConfig'
import { ContactCTA } from '../contact-cta'
import { PricingSection } from '../pricing'
import { PricingComparison } from './pricing-comparison'
import { PricingHero } from './pricing-hero'

export const metadata: Metadata = {
  title: siteConfig.marketing.pricing.pageTitle,
  description: siteConfig.marketing.pricing.pageDescription
}

export default async function PricingPage() {
  const plans = await getPublicPlans()

  return (
    <>
      <PricingHero />
      <PricingSection plans={plans} />
      <PricingComparison plans={plans} />
      <ContactCTA />
    </>
  )
}
