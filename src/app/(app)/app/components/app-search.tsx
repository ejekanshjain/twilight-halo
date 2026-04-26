'use client'

import { useParams } from 'next/navigation'
import { NavigationSearch } from '~/components/navigation-search'
import { getAppNavigation } from '~/lib/app-navigation'

type Restaurant = {
  id: string
  name: string
  role: string
}

export function AppSearch({ restaurants }: { restaurants: Restaurant[] }) {
  const params = useParams()
  const restaurantId = params?.restaurantId as string | undefined

  if (!restaurantId) {
    return null
  }

  const role = restaurants.find(r => r.id === restaurantId)?.role ?? 'member'

  return (
    <NavigationSearch
      groups={getAppNavigation(restaurantId, role)}
      dialogDescription="Search across restaurant management pages."
    />
  )
}
