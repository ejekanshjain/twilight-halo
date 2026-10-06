import { Users } from 'lucide-react'
import { notFound } from 'next/navigation'
import { PageHeading } from '~/components/page-heading'
import { getRestaurantPlanCached } from '~/lib/plan-limits'
import { canManageMembers } from '~/lib/rbac'
import { getRestaurantByIdCached } from '../../../actions/restaurants'
import { MembersContent } from './_components/members-content'

export default async function MembersPage({
  params
}: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await params
  const restaurant = await getRestaurantByIdCached(restaurantId)

  if (!restaurant?.data || !canManageMembers(restaurant.data.role)) {
    return notFound()
  }

  const plan = await getRestaurantPlanCached(restaurantId)
  const canSendInvitations = Boolean(plan && !plan.trial)

  return (
    <div className="space-y-6">
      <PageHeading
        title="Members"
        description="Invite teammates, manage roles, and remove access for this restaurant."
        icon={Users}
      />
      <MembersContent
        restaurantId={restaurantId}
        canSendInvitations={canSendInvitations}
      />
    </div>
  )
}
