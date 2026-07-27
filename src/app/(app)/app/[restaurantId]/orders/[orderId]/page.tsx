import { Lock } from 'lucide-react'
import { notFound } from 'next/navigation'
import { ErrorDisplay } from '~/components/error'
import { getRestaurantSettingsAction } from '../../../../actions/restaurants'
import { OrderDetailClient } from './_components/order-detail-client'

export default async function OrderDetailPage({
  params
}: {
  params: Promise<{ restaurantId: string; orderId: string }>
}) {
  const { restaurantId, orderId } = await params
  const settings = await getRestaurantSettingsAction(restaurantId)

  if (!settings?.data) return notFound()

  if (!settings.data.plan?.enableOrdering) {
    return (
      <ErrorDisplay
        title="Online ordering is not in your plan"
        message="Upgrade your plan to unlock this feature."
        icon={Lock}
      />
    )
  }

  return <OrderDetailClient restaurantId={restaurantId} orderId={orderId} />
}
