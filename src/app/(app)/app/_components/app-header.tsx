'use client'

import { BookOpen } from 'lucide-react'
import Link from 'next/link'
import { DashboardHeader } from '~/components/dashboard-header'
import { Button } from '~/components/ui/button'
import { useDocsFromHref } from '~/lib/docs-href'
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
  isSuperAdmin: boolean
  isImpersonating: boolean
}

export function AppHeader({
  user,
  restaurants,
  isSuperAdmin,
  isImpersonating
}: AppHeaderProps) {
  const docsHref = useDocsFromHref()

  return (
    <DashboardHeader
      user={user}
      isSuperAdmin={isSuperAdmin}
      isImpersonating={isImpersonating}
      search={<AppSearch restaurants={restaurants} />}
      actions={
        <>
          <Button asChild variant="ghost" size="sm" aria-label="Documentation">
            <Link href={docsHref}>
              <BookOpen className="size-4" aria-hidden="true" />
              <span className="hidden sm:inline">Documentation</span>
            </Link>
          </Button>
          <FeedbackDialog />
        </>
      }
    />
  )
}
