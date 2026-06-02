'use client'

import { useParams } from 'next/navigation'
import { NavigationSidebar } from '~/components/navigation-sidebar'
import { getAppNavigation } from '~/lib/app-navigation'
import { RestaurantSwitcher } from '../app/(app)/app/components/restaurant-switcher'

type Restaurant = {
  id: string
  name: string
  role: string
  logoUrl?: string | null
}

export function AppSidebar({ restaurants }: { restaurants: Restaurant[] }) {
  const params = useParams()
  const restaurantId = params?.restaurantId as string | undefined

  if (!restaurantId) {
    return null
  }

  const role = restaurants.find(r => r.id === restaurantId)?.role ?? 'member'

  return (
    <NavigationSidebar
      groups={getAppNavigation(restaurantId, role)}
      header={<RestaurantSwitcher restaurants={restaurants} />}
    />
  )
}
