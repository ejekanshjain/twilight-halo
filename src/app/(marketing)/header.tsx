import Image from 'next/image'
import Link from 'next/link'
import { ThemeToggle } from '~/components/theme-toggle'
import { Button } from '~/components/ui/button'
import { siteConfig } from '~/lib/siteConfig'

export function MarketingHeader() {
  return (
    <header className="bg-background sticky top-0 z-50 w-full border-b">
      <div className="container mx-auto flex h-24 items-center justify-between px-4 md:px-8">
        <Link
          href="/"
          className="flex items-center transition-opacity hover:opacity-90"
        >
          {siteConfig.logo ? (
            <>
              <Image
                src={siteConfig.logo}
                alt={siteConfig.name}
                width={240}
                height={72}
                className="h-14 w-auto object-contain md:h-20 dark:hidden"
                priority
              />
              {/* Dark Mode Logo */}
              {siteConfig.logoDark && (
                <Image
                  src={siteConfig.logoDark}
                  alt={siteConfig.name}
                  width={240}
                  height={72}
                  className="hidden h-14 w-auto object-contain md:h-20 dark:block"
                  priority
                />
              )}
            </>
          ) : (
            <span className="text-xl font-bold tracking-tight">
              {siteConfig.name}
            </span>
          )}
        </Link>
        <nav className="flex items-center gap-6">
          <Link
            href="/pricing"
            className="text-muted-foreground hover:text-primary text-sm font-medium transition-colors"
          >
            Pricing
          </Link>
          <ThemeToggle />
          <Button
            asChild
            className="rounded-full bg-[#FF5A26] px-6 font-bold text-white shadow-lg shadow-[#FF5A26]/20 transition-all hover:-translate-y-0.5 hover:bg-[#FF5A26]/90"
          >
            <Link href="/login">Get Started</Link>
          </Button>
        </nav>
      </div>
    </header>
  )
}
