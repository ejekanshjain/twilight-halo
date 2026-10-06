import { notFound } from 'next/navigation'
import { env } from '~/env'
import { getRestaurantByIdCached } from '../../actions/restaurants'
import { RestaurantContextProvider } from '../_components/restaurant-context'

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

  return (
    <RestaurantContextProvider
      value={{
        id: restaurant.data.id,
        name: restaurant.data.name,
        currencyCode: restaurant.data.currencyCode,
        timezone: restaurant.data.timezone,
        role: restaurant.data.role,
        appOrigin: env.BETTER_AUTH_URL.replace(/\/$/, '')
      }}
    >
      {children}
    </RestaurantContextProvider>
  )
}
