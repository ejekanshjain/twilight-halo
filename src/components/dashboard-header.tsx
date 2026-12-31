'use client'

import { ReactNode } from 'react'
import { Kbd } from '~/components/ui/kbd'
import { Separator } from '~/components/ui/separator'
import { SidebarTrigger } from '~/components/ui/sidebar'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from '~/components/ui/tooltip'
import { UserMenu } from '~/components/user-menu'

type DashboardHeaderProps = {
  user: {
    name?: string | null
    email?: string | null
    image?: string | null
  }
  search?: ReactNode
  actions?: ReactNode
  fallbackName?: string
  fallbackInitials?: string
  isAdmin?: boolean
  isImpersonating?: boolean
}

export function DashboardHeader({
  user,
  search,
  actions,
  fallbackName,
  fallbackInitials,
  isAdmin,
  isImpersonating
}: DashboardHeaderProps) {
  return (
    <header className="bg-background sticky top-0 z-50 flex h-14 shrink-0 items-center gap-2 border-b px-4">
      <Tooltip>
        <TooltipTrigger asChild>
          <SidebarTrigger className="-ml-1 hidden sm:inline-flex" />
        </TooltipTrigger>
        <TooltipContent side="right">
          Toggle Sidebar <Kbd>mod</Kbd> <Kbd>B</Kbd>
        </TooltipContent>
      </Tooltip>
      <SidebarTrigger className="-ml-1 sm:hidden" />

      {search ? (
        <>
          <Separator orientation="vertical" className="mr-2" />
          {search}
        </>
      ) : null}

      <div className="flex flex-1 items-center justify-end gap-2">
        {actions}
        <UserMenu
          user={user}
          fallbackName={fallbackName}
          fallbackInitials={fallbackInitials}
          isAdmin={isAdmin}
          isImpersonating={isImpersonating}
        />
      </div>
    </header>
  )
}
