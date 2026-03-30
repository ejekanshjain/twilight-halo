'use client'

import { LogOut } from 'lucide-react'
import { useRouter } from 'next/navigation'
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
import { signOut } from '~/lib/auth-client'

export function UserMenu({
  user
}: {
  user: { name?: string | null; email?: string | null; image?: string | null }
}) {
  const router = useRouter()

  return (
    <div className="flex items-center gap-2">
      <ThemeToggle />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="relative size-8 rounded-full">
            <Avatar className="size-8 cursor-pointer">
              <AvatarFallback className="text-foreground">
                {user.name
                  ?.split(' ')
                  .slice(0, 2)
                  .map(n => n[0])
                  .join('') || 'U'}
              </AvatarFallback>
              {user.image ? <AvatarImage src={user.image} alt="User" /> : null}
            </Avatar>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56" align="end" forceMount>
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col space-y-1">
              <p className="text-foreground text-sm leading-none font-medium">
                {user?.name ?? 'Partner'}
              </p>
              <p className="text-muted-foreground text-xs leading-none">
                {user?.email ?? ''}
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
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
