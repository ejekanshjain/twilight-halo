/**
 * @fileoverview Welcome Email Template
 *
 * Sent to users after successful account registration.
 * Welcomes the user and introduces them to the platform.
 *
 * **Usage:**
 * ```typescript
 * const { html, text } = await renderEmailTemplate('welcome', {
 *   userName: 'John Doe',
 *   companyName: 'My App'
 * })
 * ```
 *
 * @module emails/welcome
 */

import { Heading, Text } from 'react-email'
import EmailLayout from '~/emails/components/email-layout'
import { siteConfig } from '~/lib/siteConfig'

/**
 * Props for the welcome email template
 * @property {string} userName - Recipient's display name
 * @property {string} companyName - Company/app name for personalization
 */
export interface WelcomeEmailProps {
  userName: string
  companyName: string
}

export default function WelcomeEmail({
  userName,
  companyName
}: WelcomeEmailProps) {
  const previewText = `Welcome to ${companyName}! Your account has been created successfully.`

  return (
    <EmailLayout previewText={previewText} companyName={companyName}>
      <Heading className="mb-4 text-2xl font-bold text-gray-900">
        Welcome to {companyName}! 🎉
      </Heading>

      <Text className="mb-4 text-base text-gray-700">Hi {userName},</Text>

      <Text className="mb-4 text-base text-gray-700">
        Thank you for creating an account with us. We&apos;re thrilled to have
        you as part of our community!
      </Text>
    </EmailLayout>
  )
}

WelcomeEmail.PreviewProps = {
  userName: 'John Doe',
  companyName: siteConfig.name
} satisfies WelcomeEmailProps
