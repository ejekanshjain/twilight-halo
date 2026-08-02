'use client'

import { BookOpen } from 'lucide-react'
import { useParams } from 'next/navigation'
import { NavigationSearch } from '~/components/navigation-search'
import { SidebarNavGroup } from '~/components/navigation-sidebar'
import { getAppNavigation } from '~/lib/app-navigation'

type Restaurant = {
  id: string
  name: string
  role: string
}

const documentationNavigation: SidebarNavGroup = {
  label: 'Resources',
  items: [
    {
      title: 'Documentation',
      url: '/docs',
      icon: BookOpen,
      exact: true
    }
  ]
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
      groups={[
        ...getAppNavigation(restaurantId, role),
        documentationNavigation
      ]}
      dialogDescription="Search across restaurant management pages."
    />
  )
}
