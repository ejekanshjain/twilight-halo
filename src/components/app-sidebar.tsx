'use client'

import { useParams } from 'next/navigation'
import { NavigationSidebar } from '~/components/navigation-sidebar'
import { getAppNavigation } from '~/lib/app-navigation'
import { RestaurantSwitcher } from '../app/(app)/app/components/restaurant-switcher'

type Restaurant = {
  id: string
  name: string
  role: string
}

export function AppSidebar({ restaurants }: { restaurants: Restaurant[] }) {
  const params = useParams()
  const restaurantId = params?.restaurantId as string | undefined

  if (!restaurantId) {
    return null
  }

  return (
    <NavigationSidebar
      groups={getAppNavigation(restaurantId)}
      header={<RestaurantSwitcher restaurants={restaurants} />}
    />
  )
}
