'use client'

import { BookOpen } from 'lucide-react'
import { useParams } from 'next/navigation'
import { NavigationSearch } from '~/components/navigation-search'
import { SidebarNavGroup } from '~/components/navigation-sidebar'
import { getAppNavigation } from '~/lib/app-navigation'
import { useDocsFromHref } from '~/lib/docs-href'

type Restaurant = {
  id: string
  name: string
  role: string
}

export function AppSearch({ restaurants }: { restaurants: Restaurant[] }) {
  const params = useParams()
  const docsHref = useDocsFromHref()
  const restaurantId = params?.restaurantId as string | undefined

  if (!restaurantId) {
    return null
  }

  const role = restaurants.find(r => r.id === restaurantId)?.role ?? 'member'

  const documentationNavigation: SidebarNavGroup = {
    label: 'Resources',
    items: [
      {
        title: 'Documentation',
        url: docsHref,
        icon: BookOpen,
        exact: true
      }
    ]
  }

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
