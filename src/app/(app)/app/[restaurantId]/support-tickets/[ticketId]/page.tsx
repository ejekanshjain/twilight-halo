import { SupportTicketConversation } from '~/components/support/support-ticket-conversation'

export default async function AppSupportTicketDetailsPage({
  params
}: {
  params: Promise<{ restaurantId: string; ticketId: string }>
}) {
  const { restaurantId, ticketId } = await params

  return (
    <SupportTicketConversation
      mode="app"
      ticketId={ticketId}
      backHref={`/app/${restaurantId}/support-tickets`}
    />
  )
}
