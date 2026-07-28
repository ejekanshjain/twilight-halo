import { notFound } from 'next/navigation'
import { getRestaurantByIdCached } from '~/app/(app)/actions/restaurants'
import { SupportTicketConversation } from '~/components/support/support-ticket-conversation'
import { canManageBilling } from '~/lib/rbac'

export default async function AppSupportTicketDetailsPage({
  params
}: {
  params: Promise<{ restaurantId: string; ticketId: string }>
}) {
  const { restaurantId, ticketId } = await params
  const restaurant = await getRestaurantByIdCached(restaurantId)

  if (!restaurant?.data || !canManageBilling(restaurant.data.role)) {
    return notFound()
  }

  return (
    <SupportTicketConversation
      mode="app"
      ticketId={ticketId}
      backHref={`/app/${restaurantId}/support-tickets`}
      timeZone={restaurant.data.timezone}
    />
  )
}
