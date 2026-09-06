'use client'

import {
  LayoutGrid,
  LogOut,
  ShieldCheck,
  Ticket,
  UserCog,
  UserX
} from 'lucide-react'
import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState } from 'react'
import { ThemeToggle } from '~/components/theme-toggle'
import { Avatar, AvatarFallback, AvatarImage } from '~/components/ui/avatar'
import { Button } from '~/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger
} from '~/components/ui/tooltip'
import { admin, signOut } from '~/lib/auth-client'

type UserMenuProps = {
  user: {
    name?: string | null
    email?: string | null
    image?: string | null
  }
  fallbackName?: string
  fallbackInitials?: string
  wrapperClassName?: string
  /** Superadmins work in both panels, so they get a way to cross over. */
  isSuperAdmin?: boolean
  /** This session is an admin acting as someone else. */
  isImpersonating?: boolean
}

export function UserMenu({
  user,
  fallbackName = 'Unknown',
  fallbackInitials = 'NA',
  wrapperClassName = 'flex items-center gap-2',
  isSuperAdmin = false,
  isImpersonating = false
}: UserMenuProps) {
  const router = useRouter()
  const pathname = usePathname()
  const [isStopping, setIsStopping] = useState(false)

  // One entry, pointing at the panel you are not in. Account pages sit outside
  // both, and lead back to the admin panel.
  const inAdminPanel = pathname?.startsWith('/admin') ?? false
  const switchTo = inAdminPanel
    ? { href: '/app', label: 'Switch to App', Icon: LayoutGrid }
    : { href: '/admin', label: 'Switch to Admin', Icon: ShieldCheck }

  const initials =
    user.name
      ?.split(' ')
      .slice(0, 2)
      .map(part => part[0])
      .join('') || fallbackInitials

  async function stopImpersonating() {
    setIsStopping(true)
    try {
      await admin.stopImpersonating()
      router.refresh()
    } catch {
      setIsStopping(false)
    }
  }

  const trigger = (
    <Button variant="ghost" className="relative size-8 rounded-full">
      <Avatar
        className={
          isImpersonating
            ? 'ring-warning ring-offset-background size-8 cursor-pointer ring-2 ring-offset-2'
            : 'size-8 cursor-pointer'
        }
      >
        <AvatarFallback className="text-foreground">{initials}</AvatarFallback>
        {user.image ? <AvatarImage src={user.image} alt="User" /> : null}
      </Avatar>
      {isImpersonating ? (
        <span className="bg-warning text-warning-foreground ring-background absolute -right-0.5 -bottom-0.5 flex size-3.5 items-center justify-center rounded-full ring-2">
          <UserX className="size-2.5" aria-hidden="true" />
          <span className="sr-only">Impersonating a user</span>
        </span>
      ) : null}
    </Button>
  )

  return (
    <div className={wrapperClassName}>
      <ThemeToggle />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {isImpersonating ? (
            <Tooltip>
              <TooltipTrigger asChild>{trigger}</TooltipTrigger>
              <TooltipContent side="bottom">
                You are viewing the app as {user.name ?? fallbackName}
              </TooltipContent>
            </Tooltip>
          ) : (
            trigger
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56" align="end" forceMount>
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col space-y-1">
              <p className="text-foreground text-sm leading-none font-medium">
                {user.name ?? fallbackName}
              </p>
              <p className="text-muted-foreground text-xs leading-none">
                {user.email ?? ''}
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {isImpersonating ? (
            <>
              <DropdownMenuLabel className="text-warning flex items-center gap-2 text-xs font-normal">
                <UserX className="size-3.5" aria-hidden="true" />
                Viewing as this user
              </DropdownMenuLabel>
              <DropdownMenuItem
                disabled={isStopping}
                onSelect={event => {
                  // Keep the menu open while the session swaps back.
                  event.preventDefault()
                  void stopImpersonating()
                }}
              >
                <LogOut className="mr-2 size-4" />
                <span>{isStopping ? 'Stopping…' : 'Stop impersonating'}</span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          ) : null}
          {isSuperAdmin ? (
            <>
              <DropdownMenuItem asChild>
                <Link href={switchTo.href}>
                  <switchTo.Icon className="mr-2 size-4" />
                  <span>{switchTo.label}</span>
                </Link>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
            </>
          ) : null}
          <DropdownMenuItem asChild>
            <Link href="/profile">
              <UserCog className="mr-2 size-4" />
              <span>Profile</span>
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href="/support">
              <Ticket className="mr-2 size-4" />
              <span>Support</span>
            </Link>
          </DropdownMenuItem>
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
  )
}
