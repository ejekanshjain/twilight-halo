/**
 * @fileoverview Admin Panel Header Component
 *
 * Provides the top navigation bar for the admin panel with:
 * - Sidebar toggle button for collapsing/expanding the navigation
 * - Theme toggle for light/dark mode switching
 * - User profile dropdown with account info and logout
 *
 * The header is sticky and stays at the top during scrolling.
 *
 * @module app/(admin)/admin/_components/admin-header
 */

'use client'

import { AvatarImage } from '@radix-ui/react-avatar'
import { LogOut } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { FC } from 'react'
import { ThemeToggle } from '~/components/theme-toggle'
import { Avatar, AvatarFallback } from '~/components/ui/avatar'
import { Button } from '~/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import { Separator } from '~/components/ui/separator'
import { SidebarTrigger } from '~/components/ui/sidebar'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from '~/components/ui/tooltip'
import { signOut } from '~/lib/auth-client'
import { AdminSearch } from './admin-search'

/**
 * Admin Header Component
 *
 * **Features:**
 * - Responsive sidebar trigger for mobile/desktop navigation
 * - Theme switcher for light/dark mode preferences
 * - User avatar with fallback initials
 * - Dropdown menu showing user name, email, and logout option
 *
 * **User Display Logic:**
 * - Prioritizes firstName + lastName if both exist
 * - Falls back to name field if available
 * - Shows 'Admin' as default if no name is set
 *
 * @param {Object} props - Component props
 * @param {Object} props.user - User information object
 * @param {string} [props.user.name] - Full name of the user
 * @param {string} [props.user.firstName] - User's first name
 * @param {string} [props.user.lastName] - User's last name
 * @param {string} [props.user.email] - User's email address
 * @param {string} [props.user.image] - URL to user's profile image
 * @returns {JSX.Element} Sticky header with navigation controls and user menu
 */
export const AdminHeader: FC<{
  user: {
    name?: string | null
    email?: string | null
    image?: string | null
  }
}> = ({ user }) => {
  const router = useRouter()

  return (
    <header className="bg-background sticky top-0 z-50 flex h-14 shrink-0 items-center gap-2 border-b px-4">
      {/* Sidebar toggle for collapsing/expanding navigation */}
      <Tooltip>
        <TooltipTrigger asChild>
          <SidebarTrigger className="-ml-1 hidden sm:inline-flex" />
        </TooltipTrigger>
        <TooltipContent side="right">
          Toggle Sidebar{' '}
          <kbd className="bg-muted text-muted-foreground pointer-events-none inline-flex h-5 items-center gap-1 rounded border px-1.5 font-mono text-[10px] font-medium opacity-100 select-none">
            <span className="text-xs">⌘</span>B
          </kbd>
        </TooltipContent>
      </Tooltip>
      <SidebarTrigger className="-ml-1 sm:hidden" />

      <Separator orientation="vertical" className="mr-2" />

      <AdminSearch />

      <div className="flex flex-1 items-center justify-end gap-2">
        {/* Theme switcher for light/dark mode */}
        <ThemeToggle />

        {/* User profile dropdown */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" className="relative size-8 rounded-full">
              <Avatar className="cursor-pointer">
                {/* Display user initials as fallback */}
                <AvatarFallback className="text-foreground">
                  {user.name
                    ?.split(' ')
                    .slice(0, 2)
                    .map(n => n[0])
                    .join('') || 'NA'}
                </AvatarFallback>
                {/* Show profile image if available */}
                {user.image ? (
                  <AvatarImage src={user.image} alt="User avatar" />
                ) : null}
              </Avatar>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56" align="end" forceMount>
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col space-y-1">
                {/* Display full name or fallback to 'Admin' */}
                <p className="text-foreground text-sm leading-none font-medium">
                  {user?.name ?? 'Admin'}
                </p>
                <p className="text-muted-foreground text-xs leading-none">
                  {user?.email ?? ''}
                </p>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            {/* Logout action - signs out and redirects to login */}
            <DropdownMenuItem
              onClick={async () => {
                await signOut()
                router.push('/login')
              }}
            >
              <LogOut className="mr-2 size-4" />
              <span>Log out</span>
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
