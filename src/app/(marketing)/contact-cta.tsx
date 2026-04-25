import Link from 'next/link'
import { Button } from '~/components/ui/button'
import { siteConfig } from '~/lib/siteConfig'

export const ContactCTA = () => {
  return (
    <section className="bg-muted/20 border-t py-16">
      <div className="container mx-auto px-4 text-center md:px-0">
        <h2 className="mx-auto mb-4 max-w-2xl text-3xl font-bold tracking-tight text-balance sm:text-4xl">
          Ready to see {siteConfig.name} in action?
        </h2>
        <p className="text-muted-foreground mx-auto mb-8 max-w-2xl text-lg">
          Start with a free account and explore digital menus, QR ordering, and
          smart billing. Reach out to us anytime if you need a tailored setup.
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
  )
}
