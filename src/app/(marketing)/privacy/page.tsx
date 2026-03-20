/**
 * @fileoverview Privacy Policy Page
 *
 * Legal page outlining how the platform collects, uses, and protects user data.
 * Covers data collection, usage, sharing, security, and user rights.
 *
 * @module app/(marketing)/privacy/page
 */

import Link from 'next/link'

/**
 * Privacy Policy Page Component
 *
 * Displays the full privacy policy and data protection information.
 * Last updated timestamp shows when policy was last revised.
 *
 * @returns {JSX.Element} Privacy policy document
 */
export default function PrivacyPage() {
  return (
    <div className="container mx-auto max-w-4xl px-4 py-12 md:px-0">
      <h1 className="mb-8 text-4xl font-bold">Privacy Policy</h1>
      <div className="text-muted-foreground space-y-6 leading-relaxed">
        <p className="text-foreground font-medium">
          Last updated: March 20, 2026
        </p>

        <h2 className="text-foreground mt-8 text-2xl font-semibold">
          1. Information We Collect
        </h2>
        <p>
          We collect information you provide directly to us when organizing your
          restaurants, including your name, email address, payment information,
          and restaurant details. We also collect information automatically when
          you use our platform, such as your IP address and browsing behavior.
        </p>

        <h2 className="text-foreground mt-8 text-2xl font-semibold">
          2. How We Use Your Information
        </h2>
        <p>
          We use the information we collect to provide, maintain, and improve
          our services, process your transactions, manage your customer's
          orders, and send you technical notices and support messages.
        </p>

        <h2 className="text-foreground mt-8 text-2xl font-semibold">
          3. Information Sharing
        </h2>
        <p>
          We do not share your personal information with third parties except as
          necessary to provide our services (e.g., payment processors like
          Stripe or Razorpay) or to comply with the law.
        </p>

        <h2 className="text-foreground mt-8 text-2xl font-semibold">
          4. Data Security
        </h2>
        <p>
          We implement appropriate technical and organizational measures to
          ensure a level of security appropriate to the risk of processing your
          personal information and your diners' data.
        </p>

        <h2 className="text-foreground mt-8 text-2xl font-semibold">
          5. Your Rights
        </h2>
        <p>
          Depending on your location, you may have rights to access, correct,
          delete, or restrict the use of your personal data. You can exercise
          these rights by contacting us.
        </p>

        <h2 className="text-foreground mt-8 text-2xl font-semibold">
          6. Changes to this Policy
        </h2>
        <p>
          We may update this privacy policy from time to time. We will notify
          you of any changes by posting the new privacy policy on this page.
        </p>

        <h2 className="text-foreground mt-8 text-2xl font-semibold">
          7. Contact Us
        </h2>
        <p>
          If you have any questions or concerns about our Privacy Policy or our
          data practices, please{' '}
          <Link href="/contact-us" className="text-primary hover:underline">
            contact us
          </Link>
          .
        </p>
      </div>
    </div>
  )
}
