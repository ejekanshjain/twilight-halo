import { notFound } from 'next/navigation'
import { getRestaurantByIdCached } from '~/app/(app)/actions/restaurants'
import { SupportTicketsTable } from '~/components/support/support-tickets-table'
import { canManageBilling } from '~/lib/rbac'

export default async function AppSupportTicketsPage({
  params
}: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await params
  const restaurant = await getRestaurantByIdCached(restaurantId)

  if (!restaurant?.data || !canManageBilling(restaurant.data.role)) {
    return notFound()
  }

  return (
    <SupportTicketsTable
      mode="app"
      restaurantId={restaurantId}
      basePath={`/app/${restaurantId}/support-tickets`}
      timeZone={restaurant.data.timezone}
    />
  )
}
