import { Metadata } from 'next'
import { siteConfig } from '~/lib/siteConfig'
import { ContactForm } from './contact-form'

export const metadata: Metadata = {
  title: siteConfig.marketing.contact.pageTitle,
  description: siteConfig.marketing.contact.pageDescription
}

export default function ContactUsPage() {
  return (
    <div className="min-h-[calc(100svh-var(--marketing-header-height))] py-8">
      <div className="container mx-auto flex items-center px-6 md:px-12">
        <ContactForm />
      </div>
    </div>
  )
}
