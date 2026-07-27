import { Activity, Lock } from 'lucide-react'
import { notFound } from 'next/navigation'
import { ErrorDisplay } from '~/components/error'
import { PageHeading } from '~/components/page-heading'
import { getRestaurantSettingsAction } from '../../../actions/restaurants'
import { LiveSessionsClient } from './_components/live-sessions-client'

export default async function LiveSessionsPage({
  params
}: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await params
  const settings = await getRestaurantSettingsAction(restaurantId)

  if (!settings?.data) return notFound()

  if (!settings.data.plan?.enableOrdering) {
    return (
      <ErrorDisplay
        title="Online ordering is not in your plan"
        message="Upgrade your plan to unlock this feature."
        icon={Lock}
      />
    )
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Live Sessions"
        description="Open table sessions, start service, and monitor orders by table."
        icon={Activity}
      />
      <LiveSessionsClient />
    </div>
  )
}
