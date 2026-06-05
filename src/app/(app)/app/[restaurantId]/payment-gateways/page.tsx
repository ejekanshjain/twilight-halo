import { Lock } from 'lucide-react'
import { notFound } from 'next/navigation'
import { ErrorDisplay } from '~/components/error'
import { canManageBilling } from '~/lib/rbac'
import { getRestaurantSettingsAction } from '../../../actions/restaurants'
import { PaymentGatewaysContent } from './_components/payment-gateways-content'

export default async function PaymentGatewaysPage({
  params
}: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await params
  const settings = await getRestaurantSettingsAction(restaurantId)

  if (!settings?.data || !canManageBilling(settings.data.restaurant.role)) {
    return notFound()
  }

  if (!settings.data.plan?.enablePayments) {
    return (
      <ErrorDisplay
        title="Payment Gateways Not Available"
        message="Your current plan does not include payment gateway management. Upgrade your plan to unlock this feature."
        icon={Lock}
        link={{ href: `/app/${restaurantId}/billing`, text: 'Upgrade Plan' }}
      />
    )
  }

  return <PaymentGatewaysContent />
}
