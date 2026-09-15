import { getPublicPlans } from '~/lib/public-pricing'
import { ContactCTA } from './contact-cta'
import { DetailedFeatures } from './detailed-features'
import { HeroSection } from './hero-section'
import { HowItWorks } from './how-it-works'
import { PricingSection } from './pricing'
import { ProductDemo } from './product-demo'
import { Testimonials } from './testimonials'

export default async function HomePage() {
  const plans = await getPublicPlans()

  return (
    <>
      <HeroSection />
      <ProductDemo />
      <DetailedFeatures />
      <HowItWorks />
      <Testimonials />

      <PricingSection plans={plans} showComparisonLink />

      <ContactCTA />
    </>
  )
}
