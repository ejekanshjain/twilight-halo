'use client'

import { NavigationSidebar } from '~/components/navigation-sidebar'
import { RestaurantSwitcher } from './restaurant-switcher'
import { useAppNavigation } from './use-app-navigation'

type Restaurant = {
  id: string
  name: string
  role: string
  logoUrl?: string | null
}

export function AppSidebar({ restaurants }: { restaurants: Restaurant[] }) {
  const groups = useAppNavigation(restaurants)

  if (!groups.length) {
    return null
  }

  return (
    <NavigationSidebar
      groups={groups}
      header={<RestaurantSwitcher restaurants={restaurants} />}
    />
  )
}
