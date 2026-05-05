import { getPublicPlans } from '~/lib/public-pricing'
import { ContactCTA } from './contact-cta'
import { FeaturesSection } from './features'
import { HeroSection } from './hero-section'
import { HowItWorks } from './how-it-works'
import { PricingSection } from './pricing'
import { Testimonials } from './testimonials'

export default async function HomePage() {
  const plans = await getPublicPlans()

  return (
    <>
      <HeroSection />
      <FeaturesSection />
      <HowItWorks />
      <Testimonials />

      <PricingSection plans={plans} />

      <ContactCTA />
    </>
  )
}
