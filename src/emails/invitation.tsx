import { Button, Heading, Text } from 'react-email'
import EmailLayout from '~/emails/components/email-layout'
import { roleArticle } from '~/lib/rbac'
import { siteConfig } from '~/lib/siteConfig'

export interface InvitationEmailProps {
  inviteUrl: string
  restaurantName: string
  inviterName: string
  role: 'admin' | 'staff'
  companyName: string
}

export default function InvitationEmail({
  inviteUrl,
  restaurantName,
  inviterName,
  role,
  companyName
}: InvitationEmailProps) {
  const previewText = `${inviterName} has invited you to join ${restaurantName}`
  const roleLabel = roleArticle(role)

  return (
    <EmailLayout previewText={previewText} companyName={companyName}>
      <Heading className="mb-4 text-2xl font-bold text-gray-900">
        You&apos;re invited to join {restaurantName}
      </Heading>

      <Text className="mb-4 text-base text-gray-700">
        {inviterName} has invited you to join <strong>{restaurantName}</strong>{' '}
        on {companyName} as {roleLabel}.
      </Text>

      <Text className="mb-4 text-base text-gray-700">
        Click the button below to accept the invitation. You&apos;ll be asked to
        sign in (or create an account) using this email address before joining.
      </Text>

      <Button
        href={inviteUrl}
        className="bg-brand mb-4 rounded-lg px-6 py-3 text-center text-base font-semibold text-white no-underline"
      >
        Accept Invitation
      </Button>

      <Text className="mb-4 text-sm text-gray-600">
        Or copy and paste this link into your browser:
      </Text>

      <Text className="text-brand mb-4 text-sm break-all">{inviteUrl}</Text>

      <Text className="text-sm text-gray-500">
        This invitation will expire in 7 days. If you weren&apos;t expecting
        this email, you can safely ignore it.
      </Text>
    </EmailLayout>
  )
}

InvitationEmail.PreviewProps = {
  inviteUrl: 'https://example.com/invite/your_invite_token_here',
  restaurantName: 'The Hungry Halo',
  inviterName: 'Alex Chen',
  role: 'staff',
  companyName: siteConfig.name
} satisfies InvitationEmailProps
