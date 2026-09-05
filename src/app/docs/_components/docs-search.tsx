'use client'

import { BookOpen } from 'lucide-react'
import { NavigationSearch } from '~/components/navigation-search'
import { SidebarNavGroup } from '~/components/navigation-sidebar'
import { useDocsFromParam } from '~/lib/docs-href'
import { docsNavigation } from '~/lib/docs-navigation'

export function DocsSearch() {
  const { buildHref } = useDocsFromParam()

  const groups: SidebarNavGroup[] = docsNavigation.map(section => ({
    label: section.title,
    items: section.items.map(item => ({
      title: item.title,
      url: buildHref(item.href),
      icon: BookOpen
    }))
  }))

  return (
    <NavigationSearch
      groups={groups}
      dialogDescription="Search documentation pages."
      buttonLabel="Search docs…"
    />
  )
}
