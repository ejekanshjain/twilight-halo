'use client'

import { Loader2 } from 'lucide-react'
import { use } from 'react'
import { getRestaurantById } from '~/app/(app)/actions/restaurants'
import { useSafeActionQuery } from '~/lib/safe-action-client'

export default function RestaurantDashboardPage(props: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = use(props.params)

  const { data: restaurant, isLoading } = useSafeActionQuery(
    `restaurant-${restaurantId}`,
    getRestaurantById,
    restaurantId
  )

  if (isLoading) {
    return (
      <div className="flex h-[80vh] items-center justify-center">
        <Loader2 className="text-primary h-8 w-8 animate-spin" />
      </div>
    )
  }

  if (!restaurant) {
    return null
  }

  return (
    <div className="flex h-[80vh] flex-col items-center justify-center rounded-xl border border-dashed text-center">
      <h2 className="text-2xl font-bold tracking-tight">
        {restaurant.name} Workspace
      </h2>
      <p className="text-muted-foreground mt-2 max-w-sm">
        Welcome to your dashboard. Content will be populated here shortly.
      </p>
    </div>
  )
}
