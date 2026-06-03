'use client'

import { Loader2, Plus, Store } from 'lucide-react'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect } from 'react'
import { Card, CardHeader, CardTitle } from '~/components/ui/card'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { siteConfig } from '~/lib/siteConfig'
import { getRestaurants } from '../actions/restaurants'

function RestaurantCardLogo({
  logoUrl,
  name
}: {
  logoUrl?: string | null
  name: string
}) {
  if (logoUrl) {
    return (
      <div className="relative size-10 overflow-hidden rounded-lg">
        <Image
          src={logoUrl}
          alt={name}
          fill
          sizes="40px"
          className="object-cover"
          unoptimized={logoUrl.startsWith('data:')}
        />
      </div>
    )
  }
  return (
    <div className="bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground flex size-10 items-center justify-center rounded-lg transition-colors">
      <Store className="size-5" />
    </div>
  )
}

export default function AppPage() {
  const router = useRouter()
  const { data: restaurants, isLoading } = useSafeActionQuery(
    'user-restaurants',
    getRestaurants
  )

  useEffect(() => {
    if (!isLoading && restaurants && restaurants.length === 0) {
      router.replace('/app/new')
    }
  }, [restaurants, isLoading, router])

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader2 className="text-primary h-8 w-8 animate-spin" />
      </div>
    )
  }

  if (!restaurants || restaurants.length === 0) {
    return null
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 py-12">
      <div className="flex flex-col gap-2">
        <h1 className="text-4xl font-bold tracking-tight">
          Welcome to {siteConfig.name}
        </h1>
        <p className="text-muted-foreground text-lg">
          Select a restaurant to manage or create a new outlet for your
          business.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {restaurants.map(restaurant => (
          <Link
            key={restaurant.id}
            href={`/app/${restaurant.id}/dashboard`}
            className="group"
          >
            <Card className="hover:border-primary h-full cursor-pointer transition-all duration-200 hover:shadow-md">
              <CardHeader className="flex flex-row items-center gap-4">
                <RestaurantCardLogo
                  logoUrl={restaurant.logoUrl}
                  name={restaurant.name}
                />
                <div className="min-w-0 flex-1">
                  <CardTitle className="truncate text-lg">
                    {restaurant.name}
                  </CardTitle>
                  <p className="text-muted-foreground truncate text-xs">
                    {restaurant.slug}
                  </p>
                </div>
              </CardHeader>
            </Card>
          </Link>
        ))}

        <Link href="/app/new">
          <Card className="hover:border-primary hover:bg-muted/50 flex h-full cursor-pointer flex-col items-center justify-center border-dashed py-8 transition-all">
            <div className="bg-muted mb-2 flex size-10 items-center justify-center rounded-full">
              <Plus className="size-5" />
            </div>
            <div className="text-muted-foreground font-semibold">
              Add New Outlet
            </div>
          </Card>
        </Link>
      </div>
    </div>
  )
}
