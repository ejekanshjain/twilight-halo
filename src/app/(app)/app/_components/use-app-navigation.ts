import { useParams } from 'next/navigation'
import { useMemo } from 'react'
import { getAppNavigation } from '~/lib/app-navigation'

/** The pages this member can open in the current restaurant, if one is open. */
export function useAppNavigation(restaurants: { id: string; role: string }[]) {
  const params = useParams()
  const restaurantId = params?.restaurantId as string | undefined
  const role = restaurants.find(r => r.id === restaurantId)?.role ?? 'member'

  return useMemo(
    () => (restaurantId ? getAppNavigation(restaurantId, role) : []),
    [restaurantId, role]
  )
}
