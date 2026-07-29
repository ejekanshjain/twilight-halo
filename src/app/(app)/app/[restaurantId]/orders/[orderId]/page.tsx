import { OrderDetailClient } from './_components/order-detail-client'

export default async function OrderDetailPage({
  params
}: {
  params: Promise<{ restaurantId: string; orderId: string }>
}) {
  const { restaurantId, orderId } = await params

  return <OrderDetailClient restaurantId={restaurantId} orderId={orderId} />
}
