import { redirect } from 'next/navigation'
import { SupportTicketConversation } from '~/components/support/support-ticket-conversation'
import { getAuthSession } from '~/lib/auth'

export default async function AccountSupportTicketPage({
  params
}: {
  params: Promise<{ ticketId: string }>
}) {
  const { ticketId } = await params
  const authSession = await getAuthSession()

  if (!authSession) {
    return redirect(`/login?callbackUrl=/support/${ticketId}`)
  }

  return (
    <div className="mx-auto w-full max-w-5xl p-4 sm:p-6">
      <SupportTicketConversation
        mode="app"
        ticketId={ticketId}
        backHref="/support"
      />
    </div>
  )
}
