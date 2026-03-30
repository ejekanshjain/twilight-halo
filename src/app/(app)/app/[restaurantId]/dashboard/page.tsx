import { getRestaurantByIdCached } from '~/app/(app)/actions/restaurants'

export default async function RestaurantDashboardPage(props: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await props.params

  const restaurant = await getRestaurantByIdCached(restaurantId)

  if (!restaurant.data) {
    return null
  }

  return (
    <div className="flex h-[80vh] flex-col items-center justify-center rounded-xl border border-dashed text-center">
      <h2 className="text-2xl font-bold tracking-tight">
        {restaurant.data.name} Workspace
      </h2>
      <p className="text-muted-foreground mt-2 max-w-sm">
        Welcome to your dashboard. Content will be populated here shortly.
      </p>
    </div>
  )
}
