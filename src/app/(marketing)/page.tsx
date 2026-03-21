/**
 * @fileoverview Home/Landing Page
 *
 * Main public landing page showcasing the platform.
 * Displays:
 * - Hero section with value proposition
 * - Feature showcase
 * - Active pricing plans from database
 * - Call-to-action buttons
 *
 * Fetches pricing data at request time for fresh content.
 *
 * @module app/(marketing)/page
 */

import { and, asc, eq } from 'drizzle-orm'
import {
  Globe,
  Palette,
  QrCode,
  ReceiptText,
  Store,
  TrendingUp
} from 'lucide-react'
import Link from 'next/link'
import { Button } from '~/components/ui/button'
import { db } from '~/db'
import { plansTable } from '~/db/schema'
import { siteConfig } from '~/lib/siteConfig'
import { PricingSection } from './pricing'

/**
 * Home Page Component
 *
 * Renders the landing page with hero, features, and pricing.
 * Fetches active plans from the database for live pricing display.
 *
 * @returns {JSX.Element} Complete landing page with all sections
 */
export default async function HomePage() {
  const plansData = await db.query.plansTable.findMany({
    where: and(eq(plansTable.isActive, true), eq(plansTable.hidden, false)),
    orderBy: [asc(plansTable.sortOrder)],
    with: {
      prices: true
    }
  })

  // Format plans for the UI
  const plans = plansData.map(plan => ({
    id: plan.id,
    name: plan.name,
    description: plan.description,
    popular: plan.popular,
    features: {
      enable_menu_management: true, // Core feature
      enable_qr_menu: true, // Core feature
      max_restaurants: plan.maxRestaurants,
      max_tables_per_restaurant: plan.maxTablesPerRestaurant,
      max_menu_items: plan.maxMenuItems,
      max_staff_users: plan.maxStaffUsers,
      max_orders_per_month: plan.maxOrdersPerMonth,
      enable_theme_templates: plan.enableThemeTemplates,
      enable_ordering: plan.enableOrdering,
      enable_invoice_generation: plan.enableInvoicing,
      enable_payments: plan.enablePayments,
      enable_email_integration: plan.enableEmailIntegration,
      enable_whatsapp_integration: plan.enableWhatsappIntegration
    },
    prices: plan.prices.map(price => ({
      id: price.id,
      currencyCode: price.currencyCode,
      cycle: price.cycle,
      displayAmount: price.displayAmount
    }))
  }))

  return (
    <>
      {/* Hero Section */}
      <section className="container mx-auto px-4 pt-24 pb-16 text-center md:px-0 md:pt-32">
        <div className="mx-auto max-w-4xl">
          <div className="bg-background/80 text-muted-foreground ring-border/60 mx-auto inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium shadow-sm ring-1 backdrop-blur-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            <span>Restaurant QR menus · Orders · Billing</span>
          </div>
        </div>
        <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-extrabold tracking-tight text-balance sm:text-5xl md:text-6xl lg:text-7xl">
          Modernize your restaurant operations with{' '}
          <span className="from-primary to-primary/70 bg-linear-to-r bg-clip-text text-transparent">
            {siteConfig.name}
          </span>
        </h1>
        <p className="text-muted-foreground mx-auto mt-6 max-w-2xl text-lg leading-relaxed">
          A single platform to manage digital menus, table-side ordering,
          payments, and invoices—so your team can focus on hospitality instead
          of handling chaos.
        </p>
        <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <Button size="lg" className="h-12 px-8 text-base" asChild>
            <Link href="/login">Get Started for Free</Link>
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="h-12 px-8 text-base"
            asChild
          >
            <Link href="#pricing">View Pricing</Link>
          </Button>
        </div>
        <div className="text-muted-foreground mx-auto mt-8 flex max-w-3xl flex-col items-center justify-center gap-4 text-sm sm:flex-row">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span>No POS hardware required</span>
          </div>
          <div className="bg-border hidden h-4 w-px sm:block" />
          <div className="flex items-center gap-2">
            <span className="bg-primary h-2 w-2 rounded-full" />
            <span>Go live in under 30 minutes</span>
          </div>
          <div className="bg-border hidden h-4 w-px sm:block" />
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-sky-500" />
            <span>Designed for multi-location teams</span>
          </div>
        </div>
      </section>

      {/* Features Section */}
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

      {/* How it Works Section */}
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

      {/* Who it's For Section */}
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

      {/* Pricing Section */}
      <PricingSection plans={plans} />

      {/* Final CTA Section */}
      <section className="bg-muted/20 border-t py-16">
        <div className="container mx-auto px-4 text-center md:px-0">
          <h2 className="mx-auto mb-4 max-w-2xl text-3xl font-bold tracking-tight text-balance sm:text-4xl">
            Ready to see {siteConfig.name} in action?
          </h2>
          <p className="text-muted-foreground mx-auto mb-8 max-w-2xl text-lg">
            Start with a free account and explore digital menus, QR ordering,
            and smart billing. Reach out to us anytime if you need a tailored
            setup.
          </p>
          <div className="flex flex-col items-center justify-center gap-4 sm:flex-row sm:justify-center">
            <Button size="lg" className="h-11 px-8" asChild>
              <Link href="/login">Get started</Link>
            </Button>
            <Button size="lg" variant="outline" className="h-11 px-8" asChild>
              <Link href="/contact-us">Contact us</Link>
            </Button>
          </div>
          <p className="text-muted-foreground mt-6 text-xs sm:text-sm">
            Prefer talking first? Email us at{' '}
            <a
              href={`mailto:${siteConfig.contact.email}`}
              className="hover:text-primary underline underline-offset-4"
            >
              {siteConfig.contact.email}
            </a>
            .
          </p>
        </div>
      </section>
    </>
  )
}
