'use client'

import { FC } from 'react'
import { NavigationSearch } from '~/components/navigation-search'
import { adminNavigation } from '~/lib/admin-navigation'

export const AdminSearch: FC = () => {
  return (
    <NavigationSearch
      groups={adminNavigation}
      dialogDescription="Search across all admin pages and settings."
    />
  )
}
