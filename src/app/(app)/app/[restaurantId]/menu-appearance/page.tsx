import { Lock, Palette } from 'lucide-react'
import { notFound } from 'next/navigation'
import { ErrorDisplay } from '~/components/error'
import { PageHeading } from '~/components/page-heading'
import { canManageSettings } from '~/lib/rbac'
import { getRestaurantSettingsAction } from '../../../actions/restaurants'
import { ThemeEditor } from './_components/theme-editor'

export default async function MenuAppearancePage({
  params
}: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await params
  const settings = await getRestaurantSettingsAction(restaurantId)

  if (!settings?.data) return notFound()
  if (!canManageSettings(settings.data.restaurant.role)) return notFound()

  if (!settings.data.plan?.enableTheme) {
    return (
      <ErrorDisplay
        title="Theme Customization Not Available"
        message="Your current plan does not include menu appearance customization. Upgrade your plan to unlock this feature."
        icon={Lock}
        link={{ href: `/app/${restaurantId}/billing`, text: 'Upgrade Plan' }}
      />
    )
  }

  return (
    <div className="space-y-6">
      <PageHeading
        title="Menu Appearance"
        description="Customize the colors of your public menu to match your brand."
        icon={Palette}
      />
      <ThemeEditor
        restaurantId={restaurantId}
        initialTheme={settings.data.restaurant.theme}
      />
    </div>
  )
}
