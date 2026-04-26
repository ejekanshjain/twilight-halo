'use client'

import { DashboardHeader } from '~/components/dashboard-header'
import { AppSearch } from './app-search'
import { FeedbackDialog } from './feedback-dialog'

type AppHeaderProps = {
  user: {
    name?: string | null
    email?: string | null
    image?: string | null
  }
}

export function AppHeader({ user }: AppHeaderProps) {
  return (
    <DashboardHeader
      user={user}
      search={<AppSearch />}
      actions={<FeedbackDialog />}
    />
  )
}
