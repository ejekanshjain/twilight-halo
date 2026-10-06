'use client'

import { FC } from 'react'
import { DashboardHeader } from '~/components/dashboard-header'
import { AdminSearch } from './admin-search'

export const AdminHeader: FC<{
  user: {
    name?: string | null
    email?: string | null
    image?: string | null
  }
  isAdmin: boolean
  isSuperAdmin: boolean
  isImpersonating: boolean
}> = ({ user, isAdmin, isSuperAdmin, isImpersonating }) => {
  return (
    <DashboardHeader
      user={user}
      isAdmin={isAdmin}
      isImpersonating={isImpersonating}
      search={<AdminSearch isSuperAdmin={isSuperAdmin} />}
    />
  )
}
