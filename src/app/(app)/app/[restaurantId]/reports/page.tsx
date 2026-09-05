import { notFound } from 'next/navigation'
import { isManagerRole } from '~/lib/rbac'
import { getRestaurantByIdCached } from '../../../actions/restaurants'
import { ReportsPage } from './_components/reports-page'

/**
 * Reports are owner and admin only: every report shows money. The actions
 * enforce this too; the page check keeps staff from reaching an error screen.
 */
export default async function RestaurantReportsPage({
  params
}: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await params
  const restaurant = await getRestaurantByIdCached(restaurantId)

  if (!restaurant.data || !isManagerRole(restaurant.data.role)) {
    return notFound()
  }

  return <ReportsPage />
}
