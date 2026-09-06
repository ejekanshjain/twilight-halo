import { Metadata } from 'next'
import { siteConfig } from '~/lib/siteConfig'
import { ContactForm } from './contact-form'

export const metadata: Metadata = {
  title: `Contact Us | ${siteConfig.name}`,
  description: `Get in touch with the ${siteConfig.name} team. We're here to help you modernize your restaurant operations with QR ordering.`
}

export default function ContactUsPage() {
  return (
    <div className="relative h-[calc(100vh-var(--marketing-header-height))] w-full overflow-hidden bg-white font-sans antialiased dark:bg-[#0A0A0A]">
      <div className="relative z-10 container mx-auto flex h-full items-center px-6 md:px-12">
        <ContactForm />
      </div>
    </div>
  )
}
