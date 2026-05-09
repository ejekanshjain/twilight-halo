import { getPublicPlans } from '~/lib/public-pricing'
import { ContactCTA } from '../contact-cta'
import { PricingSection } from '../pricing'
import { PricingComparison } from './pricing-comparison'
import { PricingHero } from './pricing-hero'
import { Metadata } from 'next'
import { siteConfig } from '~/lib/siteConfig'

export const metadata: Metadata = {
  title: `Pricing | ${siteConfig.name}`,
  description: `Simple and transparent pricing for restaurants of all sizes. Choose the plan that fits your business and start growing with Grubbitt today.`,
}

export default async function PricingPage() {
  const plans = await getPublicPlans()

  return (
    <div className="bg-white dark:bg-[#0A0A0A]">
      <PricingHero />
      <PricingSection plans={plans} />
      <PricingComparison plans={plans} />
      <ContactCTA />
    </div>
  )
}
