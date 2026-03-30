import { notFound } from 'next/navigation'
import { getRestaurantByIdCached } from '../../actions/restaurants'

export default async function Layout({
  children,
  props
}: {
  children: React.ReactNode
  props: {
    params: Promise<{ restaurantId: string }>
  }
}) {
  const { restaurantId } = await props.params

  const restaurant = await getRestaurantByIdCached(restaurantId)

  if (!restaurant.data) {
    return notFound()
  }

  return children
}
