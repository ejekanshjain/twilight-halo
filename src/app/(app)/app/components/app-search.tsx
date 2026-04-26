'use client'

import { useParams } from 'next/navigation'
import { NavigationSearch } from '~/components/navigation-search'
import { getAppNavigation } from '~/lib/app-navigation'
import { useRestaurantContext } from './restaurant-context'

export function AppSearch() {
  const params = useParams()
  const restaurantId = params?.restaurantId as string | undefined
  const { role } = useRestaurantContext()

  if (!restaurantId) {
    return null
  }

  return (
    <NavigationSearch
      groups={getAppNavigation(restaurantId, role)}
      dialogDescription="Search across restaurant management pages."
    />
  )
}
