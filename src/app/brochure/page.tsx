import {
  BarChart3,
  Bot,
  Building2,
  ChefHat,
  Globe,
  ImageUp,
  Layers,
  type LucideIcon,
  QrCode,
  ReceiptText,
  Rocket,
  Smartphone,
  Sparkles,
  Zap
} from 'lucide-react'
import type { Metadata } from 'next'
import Image from 'next/image'
import { QRCodeSVG } from 'qrcode.react'
import { Feature, Shot } from '~/app/product-guide/sheet'
import { cn } from '~/lib/cn'
import { privatePageRobots } from '~/lib/seo'
import { siteConfig } from '~/lib/siteConfig'

// The printable source of the two-page brochure. `bun run pdfs` prints this
// page to the PDF in `public/`, so search engines index the PDF instead.
export const metadata: Metadata = {
  title: siteConfig.marketing.brochure.label,
  robots: privatePageRobots
}

const { name, url } = siteConfig
const siteHost = new URL(url).host
const stepIcons: Record<string, LucideIcon> = {
  UserPlus: Rocket,
  Layout: Sparkles,
  QrCode,
  ChefHat: Zap
}

const pillars: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: Smartphone,
    title: 'No App for Guests',
    text: 'The menu opens in the phone browser. No download, no account.'
  },
  {
    icon: Zap,
    title: 'No New Hardware',
    text: 'Run service on the phones, tablets, and laptops you own.'
  },
  {
    icon: Layers,
    title: 'One Dashboard',
    text: 'Orders, tables, bills, and reports in one place.'
  }
]

const features: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: QrCode,
    title: 'QR Table Ordering',
    text: 'Every table gets its own code. Orders arrive with the table number, options, and kitchen notes.'
  },
  {
    icon: ChefHat,
    title: 'Live Orders Board',
    text: 'New orders appear on the kitchen screen at once. The guest sees each status change on their phone.'
  },
  {
    icon: ImageUp,
    title: 'Menu From Photos',
    text: 'Upload photos of your paper menu. AI reads the dishes and prices for you to review.'
  },
  {
    icon: ReceiptText,
    title: 'Bills and Tax',
    text: 'Close a table to bill every order at once, with tax split by rate and service charges included.'
  },
  {
    icon: BarChart3,
    title: 'Reports',
    text: 'Sales, dishes, taxes, payments, and tables for any range, exported to a spreadsheet.'
  },
  {
    icon: Building2,
    title: 'Every Outlet',
    text: 'Run each outlet with its own menu, tables, and currency from one account.'
  },
  {
    icon: Globe,
    title: 'Built for Your Country',
    text: 'Your country sets the currency, tax numbers, and rounding on every bill.'
  },
  {
    icon: Bot,
    title: 'Ask Your AI Assistant',
    text: 'Connect ChatGPT or Claude to ask about sales in plain words. It can read, never change.'
  }
]

export default function BrochurePage() {
  return (
    <main className="flex flex-col items-center gap-10 bg-neutral-200 py-10 print:block print:bg-transparent print:p-0">
      <style>{'@page { size: A4; margin: 0 }'}</style>
      <Front />
      <Back />
    </main>
  )
}

/** One A4 page; `dark` switches the page to the dark theme colors. */
function Page({
  dark,
  children
}: {
  dark?: boolean
  children: React.ReactNode
}) {
  return (
    <section
      className={cn(
        'bg-background text-foreground relative flex h-[297mm] w-[210mm] break-after-page flex-col overflow-hidden px-[15mm] pt-[13mm] pb-[11mm] shadow-xl last:break-after-auto print:shadow-none',
        dark && 'dark'
      )}
    >
      {children}
    </section>
  )
}

function Front() {
  const [scan, order, pay] = siteConfig.tagline
    .split('.')
    .map(part => part.trim())

  return (
    <Page dark>
      <div
        className="from-primary/40 absolute top-[-40mm] right-[-50mm] size-[160mm] bg-radial to-transparent to-65%"
        aria-hidden="true"
      />
      <div
        className="from-success/20 absolute bottom-[-60mm] left-[-60mm] size-[170mm] bg-radial to-transparent to-65%"
        aria-hidden="true"
      />

      <header className="relative flex items-center justify-between">
        <span className="flex items-center gap-3">
          <Image src={siteConfig.logoDark} alt="" width={40} height={40} />
          <span className="text-[21px] font-bold tracking-tight">{name}</span>
        </span>
        <a href={url} className="text-[13px] font-semibold">
          {siteHost}
        </a>
      </header>

      <div className="relative mt-[14mm]">
        <h1 className="text-[52px] leading-[1.02] font-bold tracking-tighter">
          <span className="text-primary">{scan}.</span> {order}.{' '}
          <span className="text-primary">{pay}</span>
        </h1>
        <p className="mt-3 text-[28px] leading-tight font-light tracking-tight">
          {siteConfig.hero.title}
        </p>
        <p className="text-muted-foreground mt-5 max-w-[150mm] text-[14px] leading-relaxed">
          Guests scan the code on their table, browse your menu, and order from
          their phones. Each order appears on your kitchen screen the moment
          it&apos;s placed, and your team bills it from the same dashboard.
        </p>
      </div>

      <div className="ring-foreground/15 relative mt-[10mm] overflow-hidden rounded-2xl ring-1">
        <Shot
          src="live-orders.jpg"
          alt="A guest's phone next to the Live Orders board showing the same order"
          width={1700}
          height={850}
          className="rounded-none shadow-none ring-0"
        />
      </div>

      <ul className="relative mt-[9mm] grid grid-cols-3 gap-4">
        {pillars.map(({ icon: Icon, title, text }) => (
          <li key={title} className="bg-foreground/5 rounded-2xl p-4">
            <Icon className="text-primary size-5" aria-hidden="true" />
            <h2 className="mt-2.5 text-[14px] font-bold tracking-tight">
              {title}
            </h2>
            <p className="text-muted-foreground mt-1 text-[11.5px] leading-relaxed">
              {text}
            </p>
          </li>
        ))}
      </ul>

      <div className="relative mt-auto">
        <h2 className="text-primary text-[11px] font-bold tracking-[0.14em] uppercase">
          How It Works
        </h2>
        <ol className="mt-3 grid grid-cols-4 gap-3">
          {siteConfig.howItWorks.steps.map((step, i) => {
            const Icon = stepIcons[step.icon] ?? Sparkles
            return (
              <li key={step.title} className="flex flex-col gap-2">
                <span className="flex items-center gap-2">
                  <span className="bg-primary text-primary-foreground flex size-7 items-center justify-center rounded-full">
                    <Icon className="size-3.5" aria-hidden="true" />
                  </span>
                  <span className="text-muted-foreground text-[11px] font-bold">
                    0{i + 1}
                  </span>
                </span>
                <h3 className="text-[13px] font-bold">{step.title}</h3>
                <p className="text-muted-foreground text-[11px] leading-relaxed">
                  {step.description}
                </p>
              </li>
            )
          })}
        </ol>
      </div>
    </Page>
  )
}

function Back() {
  return (
    <Page>
      <p className="text-primary text-[11px] font-bold tracking-[0.14em] uppercase">
        Everything in One Place
      </p>
      <h2 className="mt-2 text-[30px] leading-[1.1] font-bold tracking-tight">
        From the Table to Your Reports
      </h2>
      <p className="text-muted-foreground mt-3 max-w-[150mm] text-[13.5px] leading-relaxed">
        {name} runs the whole service: the guest menu, the kitchen board, the
        bill, and the numbers at the end of the day.
      </p>

      <div className="relative mt-[6mm]">
        <Shot
          src="dashboard.jpg"
          alt="The dashboard with revenue, orders, live counts, and charts"
          width={1560}
          height={880}
          className="h-[78mm] rounded-b-none object-cover object-top shadow-none"
        />
        {/* The picture shows only the top of the dashboard, so fade its cut edge */}
        <div
          className="from-background absolute inset-x-0 -bottom-px h-[24mm] bg-linear-to-t to-transparent"
          aria-hidden="true"
        />
      </div>

      <div className="mt-[7mm] mb-[7mm] grid grid-cols-2 gap-x-8 gap-y-4">
        {features.map(({ icon, title, text }) => (
          <Feature key={title} icon={icon} title={title}>
            {text}
          </Feature>
        ))}
      </div>

      <div className="dark bg-background text-foreground relative mt-auto flex items-center gap-[8mm] overflow-hidden rounded-3xl p-[8mm]">
        <div
          className="from-primary/35 absolute top-[-30mm] right-[-20mm] size-[90mm] bg-radial to-transparent to-65%"
          aria-hidden="true"
        />
        <div className="relative flex-1">
          <h2 className="text-[28px] leading-tight font-bold tracking-tight">
            {siteConfig.marketing.contactCta.titlePrefix}{' '}
            <span className="text-primary">{name}</span>
          </h2>
          <p className="text-muted-foreground mt-2 text-[12.5px] leading-relaxed">
            Start on a free trial and take your first order today. To talk
            first, email us. {siteConfig.contact.expectationMessage}
          </p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {siteConfig.pricing.hero.badges.map(badge => (
              <li
                key={badge.text}
                className="bg-foreground/10 rounded-full px-3 py-1 text-[11px] font-semibold"
              >
                {badge.text}
              </li>
            ))}
          </ul>
          <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[12.5px]">
            <dt className="text-muted-foreground">Start</dt>
            <dd>
              <a href={url} className="font-semibold">
                {siteHost}
              </a>
            </dd>
            <dt className="text-muted-foreground">Email</dt>
            <dd>
              <a href={`mailto:${siteConfig.contact.email}`}>
                {siteConfig.contact.email}
              </a>
            </dd>
          </dl>
        </div>
        <div className="relative flex flex-col items-center gap-2">
          <div className="rounded-2xl bg-white p-3">
            <QRCodeSVG value={url} size={104} marginSize={0} />
          </div>
          <span className="text-muted-foreground text-[11px]">
            Scan to start free
          </span>
        </div>
      </div>

      <p className="text-muted-foreground mt-3 text-[10px]">
        Some features depend on your plan. Compare plans at {siteHost}/pricing.
      </p>
    </Page>
  )
}
