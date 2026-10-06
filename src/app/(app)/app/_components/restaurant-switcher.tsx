'use client'

import { ChevronsUpDown, LogOut, PlusCircle, StoreIcon } from 'lucide-react'
import Image from 'next/image'
import { useParams, useRouter } from 'next/navigation'
import * as React from 'react'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem
} from '~/components/ui/sidebar'
import { toastIfActionFailed, toastSuccessMessage } from '~/lib/toast-message'
import { leaveRestaurantAction } from '../../actions/members'

type Restaurant = {
  id: string
  name: string
  role: string
  logoUrl?: string | null
}

function RestaurantLogo({
  logoUrl,
  name,
  size
}: {
  logoUrl?: string | null
  name: string
  size: 'sm' | 'lg'
}) {
  if (logoUrl) {
    return (
      <div
        className={
          size === 'lg'
            ? 'relative aspect-square size-8 overflow-hidden rounded-lg'
            : 'relative size-full overflow-hidden rounded-sm'
        }
      >
        <Image
          src={logoUrl}
          alt={name}
          fill
          sizes={size === 'lg' ? '32px' : '100vw'}
          className="object-cover"
          unoptimized={logoUrl.startsWith('data:')}
        />
      </div>
    )
  }
  return size === 'lg' ? (
    <div className="bg-primary text-primary-foreground flex aspect-square size-8 items-center justify-center rounded-lg">
      <StoreIcon className="size-4" />
    </div>
  ) : (
    <StoreIcon className="size-4 shrink-0" />
  )
}

export function RestaurantSwitcher({
  restaurants
}: {
  restaurants: Restaurant[]
}) {
  const router = useRouter()
  const params = useParams()
  const activeRestaurantId = params?.restaurantId as string | undefined
  const [isLeaving, setIsLeaving] = React.useState(false)

  const activeRestaurant = React.useMemo(() => {
    return restaurants.find(r => r.id === activeRestaurantId) || restaurants[0]
  }, [restaurants, activeRestaurantId])

  const canLeave =
    !!activeRestaurant &&
    activeRestaurant.role !== 'owner' &&
    activeRestaurant.id === activeRestaurantId

  const handleLeave = async () => {
    if (!activeRestaurant || isLeaving) return
    if (
      !confirm(
        `Leave ${activeRestaurant.name}? You will lose access immediately.`
      )
    ) {
      return
    }

    setIsLeaving(true)
    try {
      const result = await leaveRestaurantAction({
        restaurantId: activeRestaurant.id
      })
      if (toastIfActionFailed(result)) return
      toastSuccessMessage('You left the restaurant')
      router.push('/app')
      router.refresh()
    } finally {
      setIsLeaving(false)
    }
  }

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              size="lg"
              className="data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground"
            >
              <RestaurantLogo
                logoUrl={activeRestaurant?.logoUrl}
                name={activeRestaurant?.name ?? ''}
                size="lg"
              />
              <div className="grid flex-1 text-left text-sm leading-tight">
                <span className="truncate font-medium">
                  {activeRestaurant?.name || 'Partner Hub'}
                </span>
              </div>
              <ChevronsUpDown className="ml-auto size-4 shrink-0" />
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            className="w-[--radix-dropdown-menu-trigger-width] min-w-56 rounded-lg"
            align="start"
            side="bottom"
            sideOffset={4}
          >
            <DropdownMenuLabel className="text-muted-foreground text-xs">
              Restaurants
            </DropdownMenuLabel>
            {restaurants.map(restaurant => (
              <DropdownMenuItem
                key={restaurant.id}
                onClick={() => router.push(`/app/${restaurant.id}/dashboard`)}
                className="gap-2 p-2"
              >
                <div className="flex size-6 items-center justify-center overflow-hidden rounded-sm border">
                  <RestaurantLogo
                    logoUrl={restaurant.logoUrl}
                    name={restaurant.name}
                    size="sm"
                  />
                </div>
                {restaurant.name}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="gap-2 p-2"
              onClick={() => router.push('/app/new')}
            >
              <div className="bg-background text-muted-foreground group-hover:text-primary flex size-6 items-center justify-center rounded-md border">
                <PlusCircle className="size-4" />
              </div>
              <div className="text-muted-foreground font-medium">
                Add new restaurant
              </div>
            </DropdownMenuItem>
            {canLeave ? (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  className="text-destructive gap-2 p-2"
                  disabled={isLeaving}
                  onClick={() => void handleLeave()}
                >
                  <div className="bg-background flex size-6 items-center justify-center rounded-md border">
                    <LogOut className="size-4" />
                  </div>
                  <div className="font-medium">
                    {isLeaving ? 'Leaving…' : 'Leave Restaurant'}
                  </div>
                </DropdownMenuItem>
              </>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  )
}
