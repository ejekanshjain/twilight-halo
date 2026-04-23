'use client'

import { useParams } from 'next/navigation'
import { NavigationSearch } from '~/components/navigation-search'
import { getAppNavigation } from '~/lib/app-navigation'

export function AppSearch() {
  const params = useParams()
  const restaurantId = params?.restaurantId as string | undefined

  if (!restaurantId) {
    return null
  }

  return (
    <NavigationSearch
      groups={getAppNavigation(restaurantId)}
      dialogDescription="Search across restaurant management pages."
    />
  )
}
