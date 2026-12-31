'use client'

import { BookOpen, Keyboard } from 'lucide-react'
import Link from 'next/link'
import { DashboardHeader } from '~/components/dashboard-header'
import { useAriaShortcut, useKeyboardHelp } from '~/components/keyboard'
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
  isAdmin: boolean
  isImpersonating: boolean
}

export function AppHeader({
  user,
  restaurants,
  isAdmin,
  isImpersonating
}: AppHeaderProps) {
  const docsHref = useDocsFromHref()
  const openHelp = useKeyboardHelp()
  const ariaShortcut = useAriaShortcut()

  return (
    <DashboardHeader
      user={user}
      isAdmin={isAdmin}
      isImpersonating={isImpersonating}
      search={<AppSearch restaurants={restaurants} />}
      actions={
        <>
          <Button
            variant="ghost"
            size="icon-sm"
            className="hidden sm:inline-flex pointer-coarse:hidden"
            onClick={openHelp}
            aria-label="Keyboard shortcuts"
            aria-keyshortcuts={ariaShortcut('?')}
            title="Keyboard shortcuts"
          >
            <Keyboard className="size-4" aria-hidden="true" />
          </Button>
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
