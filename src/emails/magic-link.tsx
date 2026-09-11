/**
 * @fileoverview Magic Link Email Template
 *
 * Sent to users who request passwordless authentication via email.
 * Contains a secure magic link that expires in 5 minutes.
 *
 * **Security:**
 * - One-time use token
 * - 5-minute expiration
 * - Token included in both clickable button and raw link
 *
 * **Usage:**
 * ```typescript
 * const { html, text } = await renderEmailTemplate('magicLink', {
 *   magicLink: 'https://example.com/auth/magic?token=your_magic_link_token_here',
 *   companyName: 'My App'
 * })
 * ```
 *
 * @module emails/magic-link
 */

import { Button, Heading, Text } from 'react-email'
import EmailLayout from '~/emails/components/email-layout'
import { siteConfig } from '~/lib/siteConfig'

/**
 * Props for the magic link email template
 * @property {string} magicLink - Complete magic link URL with token
 * @property {string} companyName - Company/app name for personalization
 */
export interface MagicLinkEmailProps {
  magicLink: string
  companyName: string
}

export default function MagicLinkEmail({
  magicLink,
  companyName
}: MagicLinkEmailProps) {
  const previewText = `Your magic link to sign in to ${companyName}`

  return (
    <EmailLayout previewText={previewText} companyName={companyName}>
      <Heading className="mb-4 text-2xl font-bold text-gray-900">
        Sign in to {companyName}
      </Heading>

      <Text className="mb-4 text-base text-gray-700">
        Click the button below to securely sign in to your account. This link
        will expire in 5 minutes.
      </Text>

      <Button
        href={magicLink}
        className="bg-brand mb-4 rounded-lg px-6 py-3 text-center text-base font-semibold text-white no-underline"
      >
        Sign In
      </Button>

      <Text className="mb-4 text-sm text-gray-600">
        Or copy and paste this link into your browser:
      </Text>

      <Text className="text-brand mb-4 text-sm break-all">{magicLink}</Text>

      <Text className="text-sm text-gray-500">
        If you didn&apos;t request this email, you can safely ignore it.
      </Text>
    </EmailLayout>
  )
}

MagicLinkEmail.PreviewProps = {
  magicLink: 'https://example.com/magic-link?token=your_magic_link_token_here',
  companyName: siteConfig.name
} satisfies MagicLinkEmailProps
