'use client'

import { BookOpen, Keyboard } from 'lucide-react'
import { useKeyboardHelp } from '~/components/keyboard'
import { NavigationSearch } from '~/components/navigation-search'
import { SidebarNavGroup } from '~/components/navigation-sidebar'
import { useDocsFromHref } from '~/lib/docs-href'
import { useAppNavigation } from './use-app-navigation'

type Restaurant = {
  id: string
  name: string
  role: string
}

export function AppSearch({ restaurants }: { restaurants: Restaurant[] }) {
  const groups = useAppNavigation(restaurants)
  const openHelp = useKeyboardHelp()
  const docsHref = useDocsFromHref()

  if (!groups.length) {
    return null
  }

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
      groups={[...groups, documentationNavigation]}
      actions={
        openHelp && [
          { label: 'Keyboard Shortcuts', icon: Keyboard, onSelect: openHelp }
        ]
      }
      dialogDescription="Search across restaurant management pages."
    />
  )
}
