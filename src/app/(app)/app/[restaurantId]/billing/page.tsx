import { CreditCard } from 'lucide-react'
import { notFound } from 'next/navigation'
import { PageHeading } from '~/components/page-heading'
import { canManageBilling } from '~/lib/rbac'
import { getRestaurantByIdCached } from '../../../actions/restaurants'
import { BillingContent } from './_components/billing-content'

export default async function BillingPage({
  params
}: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await params

  const restaurant = await getRestaurantByIdCached(restaurantId)
  if (!restaurant?.data || !canManageBilling(restaurant.data.role)) {
    return notFound()
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        icon={CreditCard}
        title="Billing"
        description="Manage your subscription, change plans, and view invoices."
      />
      <BillingContent restaurantId={restaurantId} />
    </div>
  )
}
