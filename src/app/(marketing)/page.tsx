import {
  Globe,
  Palette,
  QrCode,
  ReceiptText,
  Store,
  TrendingUp
} from 'lucide-react'

import { getPublicPlans } from '~/lib/public-pricing'
import { siteConfig } from '~/lib/siteConfig'
import { ContactCTA } from './contact-cta'
import { HeroSection } from './hero-section'
import { PricingSection } from './pricing'

export default async function HomePage() {
  const plans = await getPublicPlans()

  return (
    <>
      <HeroSection />

      <section className="bg-muted/30 py-24">
        <div className="container mx-auto px-4 md:px-0">
          <div className="mx-auto mb-16 max-w-3xl text-center">
            <h2 className="mb-4 text-3xl font-bold tracking-tight sm:text-4xl">
              Everything you need to run your restaurants
            </h2>
            <p className="text-muted-foreground text-lg">
              Empower your staff and delight your diners with a complete suite
              of digital tools designed for modern hospitality.
            </p>
          </div>

          <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3">
            {[
              {
                title: 'Multi-Location Management',
                description:
                  'Manage multiple branches or entirely different restaurant brands all under a single unified dashboard.',
                icon: Store
              },
              {
                title: 'QR Code Ordering',
                description:
                  'Diners scan table-specific QR codes to browse your menu and place orders instantly on their phones.',
                icon: QrCode
              },
              {
                title: 'Live Order Tracking',
                description:
                  'Real-time order statuses keep your kitchen and front-of-house perfectly synchronized at all times.',
                icon: TrendingUp
              },
              {
                title: 'Global Tax Configuration',
                description:
                  'Flexible taxation rules like India GST and standard sales taxes ensure you stay compliant effortlessly.',
                icon: Globe
              },
              {
                title: 'Automated Billing',
                description:
                  'Generate invoices instantly and send digital receipts via Email or WhatsApp right to your customers.',
                icon: ReceiptText
              },
              {
                title: 'Custom Brand Themes',
                description:
                  'Personalize the colors and vibe of your digital menus to perfectly match your restaurant’s unique identity.',
                icon: Palette
              }
            ].map((feature, i) => (
              <div
                key={i}
                className="bg-background rounded-2xl border p-8 shadow-sm transition-all hover:shadow-md"
              >
                <div className="bg-primary/10 text-primary mb-6 flex h-12 w-12 items-center justify-center rounded-xl">
                  <feature.icon className="h-6 w-6" />
                </div>
                <h3 className="mb-3 text-xl font-semibold">{feature.title}</h3>
                <p className="text-muted-foreground leading-relaxed">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="py-24">
        <div className="container mx-auto px-4 md:px-0">
          <div className="mx-auto mb-16 max-w-3xl text-center">
            <h2 className="mb-4 text-3xl font-bold tracking-tight sm:text-4xl">
              From zero to live in minutes
            </h2>
            <p className="text-muted-foreground text-lg">
              Set up your restaurant, generate codes, and start taking orders
              today without any complex hardware installations.
            </p>
          </div>

          <div className="grid gap-8 md:grid-cols-4">
            {[
              {
                step: '01',
                title: 'Create Account',
                description:
                  'Sign up and configure your restaurant profile, timezone, and local currency.'
              },
              {
                step: '02',
                title: 'Build Menu',
                description:
                  'Add your dishes, categories, and set up your tax rates with easy-to-use tools.'
              },
              {
                step: '03',
                title: 'Generate QR Codes',
                description:
                  'Print unique QR codes customized for every table in your dining area.'
              },
              {
                step: '04',
                title: 'Take Orders',
                description:
                  'Customers scan, order, and pay directly while your kitchen receives tickets instantly.'
              }
            ].map((item, i) => (
              <div
                key={i}
                className="relative flex flex-col items-center pt-8 text-center md:pt-0"
              >
                <div className="text-muted-foreground/20 bg-background relative z-10 mb-6 px-4 text-7xl font-black md:text-8xl">
                  {item.step}
                </div>
                <div className="relative z-10 px-2">
                  <h3 className="mb-2 text-xl font-bold">{item.title}</h3>
                  <p className="text-muted-foreground text-sm leading-relaxed">
                    {item.description}
                  </p>
                </div>
                {i !== 3 && (
                  <div className="bg-border absolute top-10 left-[50%] hidden h-px w-full md:top-12 md:block" />
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="bg-muted/20 py-24">
        <div className="container mx-auto px-4 md:px-0">
          <div className="mx-auto mb-16 max-w-3xl text-center">
            <h2 className="mb-4 text-3xl font-bold tracking-tight sm:text-4xl">
              Built for modern hospitality teams
            </h2>
            <p className="text-muted-foreground text-lg">
              Whether you run a single cafe or a fast-growing chain,{' '}
              {siteConfig.name} keeps every location consistent, compliant, and
              easy to operate.
            </p>
          </div>

          <div className="grid gap-8 md:grid-cols-3">
            <div className="bg-background relative flex flex-col rounded-2xl border p-6 shadow-sm">
              <span className="text-primary mb-2 text-xs font-semibold tracking-wide uppercase">
                Owners & Operators
              </span>
              <h3 className="mb-3 text-lg font-semibold">
                Clarity across every outlet
              </h3>
              <p className="text-muted-foreground mb-4 text-sm leading-relaxed">
                See performance, top dishes, and order volume in one place so
                you can make faster, data-backed decisions.
              </p>
              <ul className="text-muted-foreground mt-auto space-y-1 text-sm">
                <li>• Consolidated menu and tax settings</li>
                <li>• Role-based access for your team</li>
                <li>• Works across dine-in, takeaway, and delivery</li>
              </ul>
            </div>

            <div className="bg-background relative flex flex-col rounded-2xl border p-6 shadow-sm">
              <span className="text-primary mb-2 text-xs font-semibold tracking-wide uppercase">
                Managers & Staff
              </span>
              <h3 className="mb-3 text-lg font-semibold">
                Less manual work, smoother shifts
              </h3>
              <p className="text-muted-foreground mb-4 text-sm leading-relaxed">
                Reduce order errors, long queues, and back-and-forth with the
                kitchen using real-time order routing.
              </p>
              <ul className="text-muted-foreground mt-auto space-y-1 text-sm">
                <li>• Table-specific QR codes for instant orders</li>
                <li>• Clear view of open and completed tickets</li>
                <li>• Automatic bill split and payment tracking</li>
              </ul>
            </div>

            <div className="bg-background relative flex flex-col rounded-2xl border p-6 shadow-sm">
              <span className="text-primary mb-2 text-xs font-semibold tracking-wide uppercase">
                Cloud Kitchens & Chains
              </span>
              <h3 className="mb-3 text-lg font-semibold">
                Scale without losing control
              </h3>
              <p className="text-muted-foreground mb-4 text-sm leading-relaxed">
                Standardize menus, pricing, and tax rules across every brand
                while still configuring per-location specials.
              </p>
              <ul className="text-muted-foreground mt-auto space-y-1 text-sm">
                <li>• Central control, local flexibility</li>
                <li>• Multi-currency and region-ready billing</li>
                <li>• API-first foundation for future integrations</li>
              </ul>
            </div>
          </div>
        </div>
      </section>

      <PricingSection plans={plans} />

      <ContactCTA />
    </>
  )
}
