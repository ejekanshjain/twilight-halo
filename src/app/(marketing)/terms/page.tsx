/**
 * @fileoverview Terms of Service Page
 *
 * Legal page outlining the terms and conditions for using the platform.
 * Covers user agreements, billing, content restrictions, and liability.
 *
 * @module app/(marketing)/terms/page
 */

import Link from 'next/link'
import { siteConfig } from '~/lib/siteConfig'

/**
 * Terms of Service Page Component
 *
 * Displays the full terms of service agreement.
 * Last updated timestamp is shown to indicate currency.
 *
 * @returns {JSX.Element} Terms of service document
 */
export default function TermsPage() {
  return (
    <div className="container mx-auto max-w-4xl px-4 py-12 md:px-0">
      <h1 className="mb-8 text-4xl font-bold">Terms of Service</h1>
      <div className="text-muted-foreground space-y-6 leading-relaxed">
        <p className="text-foreground font-medium">
          Last updated: March 20, 2026
        </p>

        <h2 className="text-foreground mt-8 text-2xl font-semibold">
          1. Agreement to Terms
        </h2>
        <p>
          By accessing or using {siteConfig.name}, you agree to be bound by
          these Terms of Service. If you disagree with any part of the terms,
          you may not access the service.
        </p>

        <h2 className="text-foreground mt-8 text-2xl font-semibold">
          2. Description of Service
        </h2>
        <p>
          {siteConfig.name} provides a comprehensive multi-tenant SaaS platform
          for restaurant management, including table-side ordering, customized
          menus via QR codes, order management, and invoicing functionality.
        </p>

        <h2 className="text-foreground mt-8 text-2xl font-semibold">
          3. User Accounts
        </h2>
        <p>
          When you create an account with us, you must provide accurate,
          complete, and current information at all times. Failure to do so
          constitutes a breach of the Terms, which may result in immediate
          termination of your account on our Service.
        </p>

        <h2 className="text-foreground mt-8 text-2xl font-semibold">
          4. Subscription and Billing
        </h2>
        <p>
          Usage of the Service is billed on a subscription basis according to
          the billing cycle you choose (e.g., monthly). You will be billed in
          advance on a recurring and periodic basis. Depending on your region,
          you may be subject to additional local taxes which will be clearly
          indicated during checkout.
        </p>

        <h2 className="text-foreground mt-8 text-2xl font-semibold">
          5. Content Restrictions
        </h2>
        <p>
          You are responsible for the menus, data, and content you upload to{' '}
          {siteConfig.name}. Content must not be illegal, offensive, or violate
          any third-party rights. We reserve the right to terminate accounts
          that violate these restrictions.
        </p>

        <h2 className="text-foreground mt-8 text-2xl font-semibold">
          6. Changes
        </h2>
        <p>
          We reserve the right, at our sole discretion, to modify or replace
          these Terms at any time. We will provide notice before new terms take
          effect. By continuing to access or use our Service after those
          revisions become effective, you agree to be bound by the revised
          terms.
        </p>

        <h2 className="text-foreground mt-8 text-2xl font-semibold">
          7. Contact Us
        </h2>
        <p>
          If you have any questions about these Terms, please{' '}
          <Link href="/contact-us" className="text-primary hover:underline">
            contact us
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
