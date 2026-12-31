'use client'

import { ThemeToggle } from '~/components/theme-toggle'
import { Kbd } from '~/components/ui/kbd'
import { Separator } from '~/components/ui/separator'
import { SidebarTrigger } from '~/components/ui/sidebar'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from '~/components/ui/tooltip'
import { siteConfig } from '~/lib/siteConfig'
import { DocsBackLink } from './docs-back-link'
import { DocsSearch } from './docs-search'

export function DocsHeader({ isAuthenticated }: { isAuthenticated: boolean }) {
  const backHref = isAuthenticated ? '/app' : '/'
  const backLabel = isAuthenticated ? 'Dashboard' : siteConfig.name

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

      <Separator orientation="vertical" className="mr-2" />
      <DocsSearch />

      <div className="flex flex-1 items-center justify-end gap-2">
        <DocsBackLink
          isAuthenticated={isAuthenticated}
          fallbackHref={backHref}
          fallbackLabel={backLabel}
        />
        <ThemeToggle />
      </div>
    </header>
  )
}
