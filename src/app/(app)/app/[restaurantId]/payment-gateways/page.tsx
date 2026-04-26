import { notFound } from 'next/navigation'
import { getRestaurantByIdCached } from '../../../actions/restaurants'
import { PaymentGatewaysContent } from './_components/payment-gateways-content'

export default async function PaymentGatewaysPage({
  params
}: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await params
  const restaurant = await getRestaurantByIdCached(restaurantId)

  if (!restaurant?.data || restaurant.data.role !== 'owner') {
    return notFound()
  }

  return <PaymentGatewaysContent />
}
