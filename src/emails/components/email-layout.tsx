/**
 * @fileoverview Reusable email layout component with consistent styling.
 *
 * Wraps email content with a shared header and footer.
 * Uses react-email for rendering reliable, accessible HTML emails.
 *
 * **Features:**
 * - Brand-colored header with company name
 * - Responsive container with max-width
 * - Automatic footer with copyright and disclaimer
 * - Tailwind CSS support for styling
 * - Preview text for email clients
 *
 * @module emails/components/email-layout
 */

import {
  Body,
  Column,
  Container,
  Head,
  Html,
  Img,
  pixelBasedPreset,
  Preview,
  Row,
  Section,
  Tailwind,
  Text
} from 'react-email'
import { siteConfig } from '~/lib/siteConfig'

/** Brand orange. Email clients strip CSS variables, so it is a literal here. */
const BRAND = '#D83F01'

const LOGO = `${process.env.BETTER_AUTH_URL || 'http://localhost:3000'}${siteConfig.logoEmail}`

/**
 * Email Layout Props
 * @property {string} previewText - Text shown in email client preview before opening
 * @property {string} companyName - Company name displayed in header and footer
 * @property {React.ReactNode} children - Email content to display
 */
interface EmailLayoutProps {
  previewText: string
  companyName: string
  children: React.ReactNode
}

/**
 * Email Layout Component
 *
 * Wraps email content with consistent header, body, and footer styling.
 * Sets up responsive container, typography, and color scheme.
 *
 * @param {EmailLayoutProps} props - Layout configuration
 * @returns {JSX.Element} Complete email HTML structure
 */
export default function EmailLayout({
  previewText,
  companyName,
  children
}: EmailLayoutProps) {
  return (
    <Html>
      <Head />
      <Preview>{previewText}</Preview>
      <Tailwind
        config={{
          presets: [pixelBasedPreset],
          theme: { extend: { colors: { brand: BRAND } } }
        }}
      >
        <Body className="bg-gray-100 font-sans">
          <Container className="mx-auto my-8 max-w-xl rounded-lg bg-white shadow-sm">
            {/* Header: brand rule, then the lockup left-aligned with the body */}
            <Section
              className="rounded-t-lg bg-white px-8 py-5"
              style={{
                borderTop: `4px solid ${BRAND}`,
                borderBottom: '1px solid #E5E7EB'
              }}
            >
              <Row>
                <Column style={{ width: '34px', verticalAlign: 'middle' }}>
                  <Img
                    src={LOGO}
                    alt=""
                    width="34"
                    height="34"
                    className="block"
                  />
                </Column>
                <Column
                  style={{ verticalAlign: 'middle', paddingLeft: '10px' }}
                >
                  <Text className="m-0 text-lg font-bold tracking-tight text-gray-900">
                    {companyName}
                  </Text>
                </Column>
              </Row>
            </Section>

            {/* Content */}
            <Section className="px-8 py-6">{children}</Section>

            {/* Footer */}
            <Section
              className="rounded-b-lg bg-gray-50 px-8 py-6"
              style={{ borderTop: '1px solid #E5E7EB' }}
            >
              <Text className="m-0 text-center text-sm text-gray-500">
                &copy; {new Date().getUTCFullYear()} {companyName}. All rights
                reserved.
              </Text>
              <Text className="m-0 mt-2 text-center text-xs text-gray-400">
                This is an automated email. Please do not reply directly to this
                message.
              </Text>
            </Section>
          </Container>
        </Body>
      </Tailwind>
    </Html>
  )
}
