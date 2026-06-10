'use client'

import { DashboardHeader } from '~/components/dashboard-header'
import { AppSearch } from './app-search'
import { FeedbackDialog } from './feedback-dialog'

type Restaurant = {
  id: string
  name: string
  role: string
}

type AppHeaderProps = {
  user: {
    name?: string | null
    email?: string | null
    image?: string | null
  }
  restaurants: Restaurant[]
}

export function AppHeader({ user, restaurants }: AppHeaderProps) {
  return (
    <DashboardHeader
      user={user}
      search={<AppSearch restaurants={restaurants} />}
      actions={<FeedbackDialog />}
    />
  )
}
