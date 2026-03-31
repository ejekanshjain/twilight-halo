import { notFound } from 'next/navigation'
import { getRestaurantByIdCached } from '../../actions/restaurants'

export default async function Layout({
  children,
  params
}: {
  children: React.ReactNode
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await params

  const restaurant = await getRestaurantByIdCached(restaurantId)

  if (!restaurant.data) {
    return notFound()
  }

  return children
}
