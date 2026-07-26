import { Metadata } from 'next'
import { getPublicPlans } from '~/lib/public-pricing'
import { siteConfig } from '~/lib/siteConfig'
import { ContactCTA } from '../contact-cta'
import { PricingSection } from '../pricing'
import { PricingComparison } from './pricing-comparison'
import { PricingHero } from './pricing-hero'

export const metadata: Metadata = {
  title: `Pricing | ${siteConfig.name}`,
  description: `Compare Grubbitt plans, included features, and pricing for your restaurant.`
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
