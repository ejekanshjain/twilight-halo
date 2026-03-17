import { getRestaurantBySlugCached } from '~/app/(menu)/actions/restaurant'
import { getTableCached } from '~/app/(menu)/actions/table'

export default async function MenuPage({
  params: nextParams
}: {
  params: Promise<{
    restaurant: string
    table: string
  }>
}) {
  const params = await nextParams

  const restaurant = await getRestaurantBySlugCached({
    slug: params.restaurant
  })

  if (!restaurant.data) return null

  const table = await getTableCached({
    restaurantId: restaurant.data.id,
    slug: params.table
  })

  if (!table.data) return null

  console.log({
    restaurant,
    table
  })

  return <div>Menu Page</div>
}
