import { notFound } from 'next/navigation'
import { getRestaurantByIdCached } from '~/app/(app)/actions/restaurants'
import { isManagerRole } from '~/lib/rbac'
import { AddOnGroupsClient } from './_components/add-on-groups-client'

export default async function MenuItemAddOnsPage({
  params
}: {
  params: Promise<{ restaurantId: string; itemId: string }>
}) {
  const { restaurantId, itemId } = await params
  const restaurant = await getRestaurantByIdCached(restaurantId)

  if (!restaurant?.data || !isManagerRole(restaurant.data.role)) {
    return notFound()
  }

  return <AddOnGroupsClient restaurantId={restaurantId} menuItemId={itemId} />
}
