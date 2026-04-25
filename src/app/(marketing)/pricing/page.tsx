import { getPublicPlans } from '~/lib/public-pricing'
import { ContactCTA } from '../contact-cta'
import { PricingSection } from '../pricing'
import { PricingComparison } from './pricing-comparison'

export default async function PricingPage() {
  const plans = await getPublicPlans()

  return (
    <>
      <PricingSection plans={plans} />
      <PricingComparison plans={plans} />
      <ContactCTA />
    </>
  )
}
