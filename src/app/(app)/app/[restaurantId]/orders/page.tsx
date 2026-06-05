import { Lock } from 'lucide-react'
import { notFound } from 'next/navigation'
import { ErrorDisplay } from '~/components/error'
import { getRestaurantSettingsAction } from '../../../actions/restaurants'
import { OrdersClient } from './_components/orders-client'

export default async function OrdersPage({
  params
}: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await params
  const settings = await getRestaurantSettingsAction(restaurantId)

  if (!settings?.data) return notFound()

  if (!settings.data.plan?.enableOrdering) {
    return (
      <ErrorDisplay
        title="Online Ordering Not Available"
        message="Your current plan does not include online ordering. Upgrade your plan to unlock this feature."
        icon={Lock}
        link={{ href: `/app/${restaurantId}/billing`, text: 'Upgrade Plan' }}
      />
    )
  }

  return <OrdersClient />
}
