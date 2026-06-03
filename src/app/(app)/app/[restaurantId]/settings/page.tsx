import { Settings } from 'lucide-react'
import { notFound } from 'next/navigation'
import { PageHeading } from '~/components/page-heading'
import { canManageSettings } from '~/lib/rbac'
import { resolveImageUrl } from '~/lib/storage'
import { getRestaurantSettingsAction } from '../../../actions/restaurants'
import { RestaurantSettingsForm } from './_components/restaurant-settings-form'

export default async function RestaurantSettingsPage({
  params
}: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await params
  const settings = await getRestaurantSettingsAction(restaurantId)

  if (!settings?.data) {
    return notFound()
  }

  if (!canManageSettings(settings.data.restaurant.role)) {
    return notFound()
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Restaurant Settings"
        description="Manage restaurant identity, address, tax, and customer ordering options."
        icon={Settings}
      />

      <RestaurantSettingsForm
        restaurant={settings.data.restaurant}
        plan={settings.data.plan}
        logoCurrentUrl={resolveImageUrl(settings.data.restaurant.logoUrl)}
      />
    </div>
  )
}
