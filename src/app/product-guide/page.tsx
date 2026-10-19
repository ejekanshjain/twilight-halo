import {
  ArrowRight,
  BadgeCheck,
  Bot,
  Building2,
  ChefHat,
  Clock,
  FileSpreadsheet,
  Globe,
  HandCoins,
  History,
  ImageUp,
  Layers,
  type LucideIcon,
  Palette,
  Percent,
  QrCode,
  ReceiptText,
  Rocket,
  ScanLine,
  Smartphone,
  Sparkles,
  Split,
  Star,
  Users,
  UtensilsCrossed,
  Zap
} from 'lucide-react'
import type { Metadata } from 'next'
import Image from 'next/image'
import { QRCodeSVG } from 'qrcode.react'
import { PAYMENT_METHOD_LABELS } from '~/lib/billing-domain'
import { MAX_MENU_IMPORT_IMAGES } from '~/lib/constants'
import { privatePageRobots } from '~/lib/seo'
import { siteConfig } from '~/lib/siteConfig'
import { Feature, Sheet, SheetTitle, Shot } from './sheet'

// The printable source of the downloadable product guide. `bun run
// product-guide` prints this page to the PDF in `public/`, so search engines
// index the PDF instead.
export const metadata: Metadata = {
  title: siteConfig.marketing.productGuide.label,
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
const teamPoints = [
  {
    title: 'Fewer Trips to the Table',
    description:
      'Guests order and reorder from their phones, so staff spend the shift serving instead of taking orders.'
  },
  {
    title: 'Fewer Kitchen Mix-Ups',
    description:
      'Each order reaches the board with its table, options, and notes, exactly as the guest entered them.'
  },
  {
    title: 'Every Outlet, One Account',
    description:
      'Run each outlet with its own menu, tables, prices, and tax rules, and switch between them in one tap.'
  }
]
const serviceLoop = ['Scan', 'Order', 'Prepare', 'Serve', 'Bill', 'Report']
const orderStatuses = ['Pending', 'Preparing', 'Ready', 'Completed']
const reportNames = ['Sales', 'Items', 'Taxes', 'Payments', 'Tables']
const paymentMethods = Object.values(PAYMENT_METHOD_LABELS)

export default function ProductGuidePage() {
  return (
    <main className="flex flex-col items-center gap-10 bg-neutral-200 py-10 print:block print:bg-transparent print:p-0">
      <style>{'@page { size: A4; margin: 0 }'}</style>
      <Cover />
      <Overview />
      <GuestExperience />
      <LiveService />
      <Menu />
      <Billing />
      <Insights />
      <GetStarted />
    </main>
  )
}

function Cover() {
  const [scan, order, pay] = siteConfig.tagline
    .split('.')
    .map(part => part.trim())

  return (
    <section className="dark bg-background text-foreground relative flex h-[297mm] w-[210mm] break-after-page flex-col overflow-hidden px-[16mm] pt-[14mm] pb-[12mm] shadow-xl last:break-after-auto print:shadow-none">
      <div
        className="from-primary/40 absolute top-[-30mm] right-[-40mm] size-[150mm] bg-radial to-transparent to-65%"
        aria-hidden="true"
      />
      <div
        className="from-success/25 absolute bottom-[-50mm] left-[-50mm] size-[160mm] bg-radial to-transparent to-65%"
        aria-hidden="true"
      />

      <header className="relative flex items-center justify-between">
        <span className="flex items-center gap-3">
          <Image src={siteConfig.logoDark} alt="" width={44} height={44} />
          <span className="text-[22px] font-bold tracking-tight">{name}</span>
        </span>
        <span className="border-foreground/20 text-foreground/80 rounded-full border px-4 py-1.5 text-[11px] font-semibold tracking-[0.14em] uppercase">
          {siteConfig.marketing.productGuide.label}
        </span>
      </header>

      <div className="relative mt-[22mm]">
        <h1 className="text-[56px] leading-[1.02] font-bold tracking-tighter">
          <span className="text-primary">{scan}.</span> {order}.{' '}
          <span className="text-primary">{pay}</span>
        </h1>
        <p className="text-foreground/85 mt-4 text-[30px] leading-tight font-light tracking-tight">
          {siteConfig.hero.title}
        </p>
        <p className="text-muted-foreground mt-6 max-w-[140mm] text-[15px] leading-relaxed">
          Guests scan a table QR code, browse your menu, and order from their
          phones. Your team runs service, billing, and reports from one
          dashboard, on the devices you already own.
        </p>
      </div>

      <div className="ring-foreground/15 relative mt-auto overflow-hidden rounded-3xl ring-1">
        <Shot
          src="scan.jpg"
          alt="A table card with a QR code next to a phone scanning it"
          width={1200}
          height={950}
          className="rounded-none shadow-none ring-0"
        />
      </div>

      <footer className="text-muted-foreground relative mt-[10mm] flex items-center justify-between text-[12px]">
        <ul className="flex gap-2">
          {['QR Ordering', 'Live Orders', 'Billing', 'Reports'].map(label => (
            <li
              key={label}
              className="bg-foreground/10 text-foreground/85 rounded-full px-3 py-1 font-medium"
            >
              {label}
            </li>
          ))}
        </ul>
        <a href={url} className="text-foreground font-semibold">
          {siteHost}
        </a>
      </footer>
    </section>
  )
}

function Overview() {
  return (
    <Sheet page={2} section="Overview">
      <SheetTitle
        eyebrow={`Why ${name}`}
        title="QR Ordering and Restaurant Management in One Place"
        lead={`${name} takes an order from the table to the kitchen, the bill, and your reports. Guests order without an app. Your team sees each order the moment it's placed and bills it from the same dashboard.`}
      />

      <div className="mt-[8mm] grid grid-cols-2 gap-x-8 gap-y-5">
        <Feature icon={Smartphone} title="No App for Guests">
          The menu opens in the phone&apos;s browser. Guests don&apos;t install
          anything or create an account.
        </Feature>
        <Feature icon={Zap} title="No New Hardware">
          Run service on the phones, tablets, and laptops your team already
          uses.
        </Feature>
        <Feature icon={Layers} title="One Place for Service">
          Orders, tables, invoices, and payments share one dashboard, so nobody
          types an order twice.
        </Feature>
        <Feature icon={Globe} title="Built for Your Country">
          Your country sets the currency, the tax numbers, and the rounding
          rules on every bill.
        </Feature>
      </div>

      <h3 className="mt-[9mm] text-[18px] font-bold tracking-tight">
        How It Works
      </h3>
      <p className="text-muted-foreground mt-1 text-[12.5px]">
        {siteConfig.howItWorks.description}
      </p>
      <ol className="mt-5 grid grid-cols-4 gap-3">
        {siteConfig.howItWorks.steps.map((step, i) => {
          const Icon = stepIcons[step.icon] ?? Sparkles
          return (
            <li
              key={step.title}
              className="border-border bg-muted/40 rounded-2xl border p-4"
            >
              <span className="flex items-center justify-between">
                <span className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-full">
                  <Icon className="size-4" aria-hidden="true" />
                </span>
                <span className="text-primary/30 text-[22px] font-black">
                  0{i + 1}
                </span>
              </span>
              <h4 className="mt-3 text-[13.5px] font-bold">{step.title}</h4>
              <p className="text-muted-foreground mt-1 text-[11.5px] leading-relaxed">
                {step.description}
              </p>
            </li>
          )
        })}
      </ol>

      <h3 className="mt-[8mm] text-[18px] font-bold tracking-tight">
        {siteConfig.marketing.howItWorks.teamsTitle.lead}{' '}
        {siteConfig.marketing.howItWorks.teamsTitle.accent}{' '}
        {siteConfig.marketing.howItWorks.teamsTitle.suffix}
      </h3>
      <ul className="mt-4 mb-[8mm] grid grid-cols-3 gap-5">
        {teamPoints.map(team => (
          <li key={team.title} className="border-primary border-l-2 pl-3">
            <h4 className="text-[13px] font-bold">{team.title}</h4>
            <p className="text-muted-foreground mt-1 text-[11.5px] leading-relaxed">
              {team.description}
            </p>
          </li>
        ))}
      </ul>

      <div className="dark bg-background text-foreground mt-auto rounded-2xl p-6 pt-5">
        <p className="text-primary text-[11px] font-bold tracking-[0.14em] uppercase">
          The Service Loop
        </p>
        <p className="mt-2 text-[16px] font-semibold tracking-tight">
          Every order follows the same path, and you see each step.
        </p>
        <ol className="mt-4 flex items-center justify-between">
          {serviceLoop.map((step, i) => (
            <li key={step} className="flex items-center gap-2">
              <span className="bg-foreground/10 rounded-full px-3 py-1.5 text-[12px] font-semibold">
                {step}
              </span>
              {i < serviceLoop.length - 1 && (
                <ArrowRight
                  className="text-muted-foreground size-3.5"
                  aria-hidden="true"
                />
              )}
            </li>
          ))}
        </ol>
      </div>
    </Sheet>
  )
}

const guestSteps: { icon: LucideIcon; title: string; text: string }[] = [
  {
    icon: ScanLine,
    title: 'Scan the Table',
    text: 'Guests point their camera at the QR code. Your menu opens with the table already selected.'
  },
  {
    icon: UtensilsCrossed,
    title: 'Browse',
    text: 'Photos, prices, and dietary markers for every dish, plus search and a vegetarian-only toggle. Sold-out dishes show as sold out.'
  },
  {
    icon: Sparkles,
    title: 'Choose Options',
    text: 'Guests pick the sizes, sides, and toppings you offer. Required choices must be made before a dish goes in the cart.'
  },
  {
    icon: ReceiptText,
    title: 'Order',
    text: 'The cart shows every charge and the tax before guests confirm. They add their name and any notes for the kitchen.'
  },
  {
    icon: Clock,
    title: 'Track',
    text: 'The order status updates on the phone as your team moves it from pending to ready.'
  },
  {
    icon: Star,
    title: 'Rate',
    text: 'When an order is complete, guests rate it from 1 to 5 stars. Ratings appear on your Reviews page.'
  }
]

function GuestExperience() {
  return (
    <Sheet page={3} section="Guest Experience">
      <SheetTitle
        eyebrow="What Guests See"
        title="A Menu That Opens From the Table"
        lead="Guests order when they're ready, without waiting to catch a server. Every order arrives with its table number, so food reaches the right seat."
      />

      <div className="mt-[9mm] grid grid-cols-[62mm_1fr] items-start gap-[10mm]">
        <div className="overflow-hidden rounded-[34px] border-[7px] border-neutral-900 shadow-xl">
          <Image
            src="/hero-screen-light.png"
            alt="A vegetarian menu with soup, halloumi fries, and Welsh rarebit on a phone"
            width={863}
            height={1822}
            unoptimized
            loading="eager"
            className="h-auto w-full"
          />
        </div>

        <ol className="flex flex-col gap-5">
          {guestSteps.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="flex gap-3">
              <span className="bg-primary/10 text-primary relative flex size-9 shrink-0 items-center justify-center rounded-full">
                <Icon className="size-4" aria-hidden="true" />
                <span className="bg-primary text-primary-foreground absolute -top-1 -right-1 flex size-4 items-center justify-center rounded-full text-[9px] font-bold">
                  {i + 1}
                </span>
              </span>
              <div>
                <h3 className="text-[14px] font-bold tracking-tight">
                  {title}
                </h3>
                <p className="text-muted-foreground mt-0.5 text-[12px] leading-relaxed">
                  {text}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="border-primary/30 bg-primary/5 mt-auto flex gap-3 rounded-2xl border p-5">
        <HandCoins
          className="text-primary size-5 shrink-0"
          aria-hidden="true"
        />
        <p className="text-[12.5px] leading-relaxed">
          <span className="font-bold">Guests pay your team.</span> At the end of
          the meal, guests pay at the counter or the table. Your staff record
          the payment on the invoice, so the bill and the till always match.
        </p>
      </div>
    </Sheet>
  )
}

function LiveService() {
  return (
    <Sheet page={4} section="Live Service">
      <SheetTitle
        eyebrow="Run Service"
        title="Every Order on One Live Board"
        lead="Keep Live Orders open on a kitchen or counter screen. New orders appear as guests place them, and the guest's phone follows each change."
      />

      <Shot
        src="live-orders.jpg"
        alt="The Live Orders board next to a guest's phone showing the same order"
        width={1700}
        height={850}
        className="mt-[8mm]"
      />

      <ol className="mt-[6mm] flex items-center justify-center gap-2">
        {orderStatuses.map((status, i) => (
          <li key={status} className="flex items-center gap-2">
            <span className="border-border rounded-full border px-3.5 py-1 text-[12px] font-semibold">
              {status}
            </span>
            {i < orderStatuses.length - 1 && (
              <ArrowRight
                className="text-muted-foreground size-3.5"
                aria-hidden="true"
              />
            )}
          </li>
        ))}
      </ol>

      <div className="mt-[8mm] grid grid-cols-2 items-start gap-[8mm]">
        <div className="flex flex-col gap-5">
          <Feature icon={ChefHat} title="One Tap per Step">
            Move an order along with Prepare, Mark Ready, and Complete. Guest
            notes, such as No onions, appear on the card.
          </Feature>
          <Feature icon={Users} title="Orders From Staff Too">
            Take an order at the table and enter it yourself. It joins the same
            board, marked as a staff order.
          </Feature>
          <Feature icon={ReceiptText} title="Close the Table">
            One visit is one session. When guests leave, close it and every
            completed order goes onto one invoice.
          </Feature>
        </div>
        <div>
          <Shot
            src="sessions.jpg"
            alt="Live Sessions showing four active tables and two free tables"
            width={1560}
            height={560}
          />
          <p className="text-muted-foreground mt-3 text-[11.5px] leading-relaxed">
            Live Sessions shows every table at a glance: which ones are seated,
            when they sat down, and how many orders are still cooking.
          </p>
        </div>
      </div>
    </Sheet>
  )
}

function Menu() {
  return (
    <Sheet page={5} section="Menu">
      <SheetTitle
        eyebrow="Build Your Menu"
        title="From Paper Menu to QR Menu"
        lead={`Upload up to ${MAX_MENU_IMPORT_IMAGES} photos of your paper menu. AI reads the dishes, prices, and categories, and you review them before anything goes live.`}
      />

      <Shot
        src="import.jpg"
        alt="A paper menu next to the menu photo upload step"
        width={1700}
        height={946}
        className="mt-[8mm]"
      />

      <div className="mt-[7mm] grid grid-cols-2 gap-[6mm]">
        <Shot
          src="menu-items.jpg"
          alt="The menu items list with prices, dietary type, and availability"
          width={1560}
          height={830}
        />
        <Shot
          src="appearance.jpg"
          alt="Menu Appearance with an AI theme prompt"
          width={1560}
          height={946}
        />
      </div>

      <div className="mt-[8mm] grid grid-cols-2 gap-x-8 gap-y-5">
        <Feature icon={ImageUp} title="Import From Photos">
          Skip the retyping. Fix any misread price, then publish.
        </Feature>
        <Feature icon={UtensilsCrossed} title="Change Dishes Anytime">
          Edit prices, photos, and dietary types, or mark a dish sold out. The
          guest menu updates at once.
        </Feature>
        <Feature icon={Layers} title="Add-ons and Options">
          Offer sizes, sides, and toppings, each with its own price.
        </Feature>
        <Feature icon={Palette} title="Match Your Brand">
          Describe your restaurant and AI suggests colors for light and dark
          mode. Adjust any color before you save.
        </Feature>
      </div>
    </Sheet>
  )
}

function Billing() {
  return (
    <Sheet page={6} section="Billing">
      <SheetTitle
        eyebrow="Bill and Get Paid"
        title="Invoices That Add Up Every Time"
        lead={`${name} turns a table's orders into one invoice, works out the tax, and keeps a running balance until the bill is paid.`}
      />

      <Shot
        src="invoice.jpg"
        alt="A paid invoice with line items, service charge, tax, and the customer"
        width={1560}
        height={908}
        className="mt-[8mm]"
      />

      <div className="mt-[9mm] grid grid-cols-2 gap-x-8 gap-y-5">
        <Feature icon={ReceiptText} title="One Bill per Visit">
          Close a table and every completed order of the visit goes onto one
          invoice.
        </Feature>
        <Feature icon={Split} title="Split Bills">
          Pick the orders for each invoice when guests want to pay separately.
        </Feature>
        <Feature icon={Percent} title="Tax by Rate">
          Set up tax classes once. Invoices print one row per rate, such as CGST
          and SGST.
        </Feature>
        <Feature icon={HandCoins} title="Service Charges">
          Add a service charge or fee. Guests see it in the cart before they
          order.
        </Feature>
        <Feature icon={BadgeCheck} title="Payments and Refunds">
          Record full or part payments, and refund them when needed. The balance
          due updates at once.
        </Feature>
        <Feature icon={History} title="A Clear Record">
          Voided invoices and payments stay on file with the reason, who made
          the change, and when.
        </Feature>
      </div>

      <p className="text-muted-foreground border-border mt-auto border-t pt-4 text-[11.5px]">
        Record payments by {paymentMethods.join(', ')}. Amounts follow your
        currency&apos;s decimals, from 0 for the yen to 3 for the Kuwaiti dinar.
      </p>
    </Sheet>
  )
}

function Insights() {
  return (
    <Sheet page={7} section="Insights">
      <SheetTitle
        eyebrow="Know Your Numbers"
        title="Sales, Dishes, and Tables at a Glance"
        lead="The dashboard shows revenue, orders, and what's cooking right now. Reports break each figure down for any range of up to one year."
      />

      <Shot
        src="dashboard.jpg"
        alt="The dashboard with revenue, orders, live counts, and charts"
        width={1560}
        height={880}
        className="mt-[8mm]"
      />

      <ul className="mt-[6mm] flex justify-center gap-2">
        {reportNames.map(report => (
          <li
            key={report}
            className="bg-primary/10 text-primary rounded-full px-3.5 py-1 text-[12px] font-semibold"
          >
            {report}
          </li>
        ))}
      </ul>

      <div className="mt-[8mm] grid grid-cols-2 gap-x-8 gap-y-5">
        <Feature icon={FileSpreadsheet} title="Export for Your Accountant">
          Download any report as a CSV file that opens in Excel, Numbers, or
          Google Sheets.
        </Feature>
        <Feature icon={Clock} title="Your Restaurant's Hours">
          Days follow your restaurant&apos;s timezone, so a late order counts on
          the right day.
        </Feature>
        <Feature icon={Building2} title="Every Outlet in One Account">
          Add outlets and switch between them from the sidebar. Each keeps its
          own menu, tables, and currency.
        </Feature>
        <Feature icon={Bot} title="Ask Your AI Assistant">
          Connect ChatGPT or Claude and ask about sales in plain words. AI tools
          can read your data but never change it.
        </Feature>
        <Feature icon={Star} title="Guest Ratings">
          Read every rating and comment, and open the order to see what was
          served.
        </Feature>
        <Feature icon={Percent} title="Tax Return Ready">
          The Taxes report lists taxable sales and tax collected per rate, as
          printed on your invoices.
        </Feature>
      </div>
    </Sheet>
  )
}

const startSteps = [
  {
    title: 'Sign In',
    text: 'Use your email, Google, or GitHub. Enter your restaurant, country, and timezone.'
  },
  {
    title: 'Import Your Menu',
    text: 'Upload photos of your paper menu, or add dishes by hand.'
  },
  {
    title: 'Check Tax and Charges',
    text: 'Confirm your tax classes and any service charge.'
  },
  {
    title: 'Print Your QR Codes',
    text: 'Print one code per table from the Tables page.'
  },
  {
    title: 'Place a Test Order',
    text: 'Scan a code with your phone, order, and find it on Live Orders.'
  }
]

const roles = [
  {
    role: 'Owner',
    text: 'Everything, including ownership transfer and deleting the restaurant.'
  },
  {
    role: 'Admin',
    text: 'Everything an owner can do, except ownership transfer and deletion.'
  },
  {
    role: 'Staff',
    text: 'Live sessions, orders, tables, and recording payments.'
  }
]

function GetStarted() {
  return (
    <Sheet page={8} section="Get Started">
      <SheetTitle
        eyebrow="Get Started"
        title="Take Your First Order Today"
        lead="Set up runs in the browser. Your restaurant opens on a free trial, so you can try every step before you pick a plan."
      />

      <div className="mt-[9mm] grid grid-cols-[1fr_68mm] gap-[9mm]">
        <ol className="flex flex-col gap-4">
          {startSteps.map((step, i) => (
            <li key={step.title} className="flex gap-3">
              <span className="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-full text-[12px] font-bold">
                {i + 1}
              </span>
              <div>
                <h3 className="text-[13.5px] font-bold">{step.title}</h3>
                <p className="text-muted-foreground text-[12px] leading-relaxed">
                  {step.text}
                </p>
              </div>
            </li>
          ))}
        </ol>

        <div className="border-border bg-muted/40 rounded-2xl border p-5">
          <h3 className="flex items-center gap-2 text-[13.5px] font-bold">
            <Users className="text-primary size-4" aria-hidden="true" />
            Roles for Your Team
          </h3>
          <dl className="mt-3 flex flex-col gap-3">
            {roles.map(({ role, text }) => (
              <div key={role}>
                <dt className="text-[12.5px] font-semibold">{role}</dt>
                <dd className="text-muted-foreground text-[11.5px] leading-relaxed">
                  {text}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      </div>

      <div className="dark bg-background text-foreground relative mt-auto flex items-center gap-[8mm] overflow-hidden rounded-3xl p-[8mm]">
        <div
          className="from-primary/35 absolute top-[-30mm] right-[-20mm] size-[90mm] bg-radial to-transparent to-65%"
          aria-hidden="true"
        />
        <div className="relative flex-1">
          <h2 className="text-[30px] leading-tight font-bold tracking-tight">
            {siteConfig.marketing.contactCta.titlePrefix}{' '}
            <span className="text-primary">{name}</span>
          </h2>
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
          <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[12.5px]">
            <dt className="text-muted-foreground">Start</dt>
            <dd>
              <a href={url} className="font-semibold">
                {siteHost}
              </a>
            </dd>
            <dt className="text-muted-foreground">Plans</dt>
            <dd>
              <a href={`${url}/pricing`}>{siteHost}/pricing</a>
            </dd>
            <dt className="text-muted-foreground">Help</dt>
            <dd>
              <a href={`${url}/docs`}>{siteHost}/docs</a>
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
            <QRCodeSVG value={url} size={112} marginSize={0} />
          </div>
          <span className="text-muted-foreground flex items-center gap-1 text-[11px]">
            <ScanLine className="size-3" aria-hidden="true" />
            Scan to start
          </span>
        </div>
      </div>

      <p className="text-muted-foreground mt-4 text-[10.5px]">
        Some features depend on your plan. Compare plans at {siteHost}/pricing.
      </p>
    </Sheet>
  )
}
