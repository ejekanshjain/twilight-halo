import Image from 'next/image'
import Link from 'next/link'
import { ThemeToggle } from '~/components/theme-toggle'
import { Button } from '~/components/ui/button'
import { siteConfig } from '~/lib/siteConfig'

export function MarketingHeader() {
  return (
    <header className="fixed top-0 z-50 w-full border-b border-zinc-200/50 bg-white transition-all duration-300 dark:border-white/5 dark:bg-[#0A0A0A]">
      <div className="container mx-auto flex h-24 items-center justify-between px-4 md:px-8">
        
        {/* LEFT: Identity */}
        <Link
          href="/"
          className="flex items-center transition-transform hover:scale-[1.02]"
        >
          {siteConfig.logo ? (
            <>
              <Image
                src={siteConfig.logo}
                alt={siteConfig.name}
                width={240}
                height={72}
                className="h-14 w-auto object-contain md:h-16 dark:hidden"
                priority
              />
              <Image
                src={siteConfig.logoDark}
                alt={siteConfig.name}
                width={240}
                height={72}
                className="hidden h-14 w-auto object-contain md:h-16 dark:block"
                priority
              />
            </>
          ) : (
            <span className="text-2xl font-black tracking-tighter text-[#0A0A0A] dark:text-white">
              {siteConfig.name.toUpperCase()}
            </span>
          )}
        </Link>

        {/* CENTER: Exploration */}
        <nav className="hidden items-center gap-10 lg:flex">
          {[
            { name: 'Features', href: '/#features' },
            { name: 'How it Works', href: '/#how-it-works' },
            { name: 'Reviews', href: '/#testimonials' },
            { name: 'Pricing', href: '/pricing' }
          ].map((link) => (
            <Link
              key={link.name}
              href={link.href}
              className="relative py-2 text-[14px] font-semibold tracking-tight text-zinc-600 transition-colors hover:text-[#0A0A0A] dark:text-zinc-400 dark:hover:text-white group"
            >
              {link.name}
              <span className="absolute bottom-0 left-1/2 h-0.5 w-0 -translate-x-1/2 bg-[#FF5A26] transition-all duration-300 group-hover:w-full" />
            </Link>
          ))}
        </nav>

        {/* RIGHT: Action */}
        <div className="flex items-center gap-4 md:gap-8">
          <div className="hidden items-center gap-8 md:flex">
            <ThemeToggle />
            <Link
              href="/login"
              className="text-[14px] font-semibold tracking-tight text-zinc-700 transition-colors hover:text-[#0A0A0A] dark:text-zinc-300 dark:hover:text-white"
            >
              Log In
            </Link>
          </div>

          <Button
            asChild
            className="rounded-full bg-[#FF5A26] px-8 py-6 text-[14px] font-bold text-white shadow-xl shadow-[#FF5A26]/20 transition-all hover:-translate-y-1 hover:bg-[#FF5A26]/90 active:scale-95"
          >
            <Link href="/login">Start for Free</Link>
          </Button>
        </div>
      </div>
    </header>
  )
}
