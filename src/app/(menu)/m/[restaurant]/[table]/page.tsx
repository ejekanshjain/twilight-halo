import { and, eq, gt, or } from 'drizzle-orm'
import { notFound } from 'next/navigation'
import { getGuestInfo } from '~/app/(menu)/actions/guest'
import { getMenuItemsCached } from '~/app/(menu)/actions/menu-items'
import { getRestaurantBySlugCached } from '~/app/(menu)/actions/restaurant'
import { getTableCached } from '~/app/(menu)/actions/table'
import { db } from '~/db'
import { subscriptionsTable } from '~/db/schema'
import { sortArrayOfObjects } from '~/lib/sort-array-of-objects'
import { buildThemeCss, hasThemeColors } from '~/lib/theme'
import { Menu } from './menu'
import { MenuData } from './types'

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

  if (!restaurant.data) return notFound()

  const restaurantId = restaurant.data.id

  const now = new Date()

  const sub = await db.query.subscriptionsTable.findFirst({
    where: and(
      eq(subscriptionsTable.restaurantId, restaurantId),
      or(
        and(
          or(
            eq(subscriptionsTable.status, 'active'),
            eq(subscriptionsTable.status, 'trialing')
          ),
          gt(subscriptionsTable.currentPeriodEnd, now)
        ),
        and(
          eq(subscriptionsTable.status, 'past_due'),
          gt(subscriptionsTable.graceEndsAt, now)
        )
      )
    ),
    with: { plan: true }
  })

  const plan = sub?.plan
  if (!plan) return notFound()

  const [table, menuItems, guestInfo] = await Promise.all([
    getTableCached({
      restaurantId,
      slug: params.table
    }),
    getMenuItemsCached({
      restaurantId
    }),
    getGuestInfo()
  ])

  if (!table.data || !menuItems.data?.length) return notFound()

  const uniqueCategories: Record<string, MenuData['menuItems'][number]> = {}

  menuItems.data.forEach(item => {
    if (!item.category) return
    if (!uniqueCategories[item.category.id]) {
      uniqueCategories[item.category.id] = { ...item.category, items: [] }
    }

    uniqueCategories[item.category.id]!.items.push({
      ...item,
      addOnGroups: item.addOnGroups.filter(group => group.addOns.length > 0)
    })
  })

  const restaurantTheme = restaurant.data.theme ?? null
  const themeCss =
    restaurantTheme && hasThemeColors(restaurantTheme)
      ? buildThemeCss(restaurantTheme)
      : null

  const menuData: MenuData = {
    restaurant: {
      id: restaurant.data.id,
      name: restaurant.data.name,
      currencyCode: restaurant.data.currencyCode,
      enableOrdering: plan.enableOrdering && restaurant.data.enableOrdering,
      enablePayment: plan.enablePayments && restaurant.data.enablePayment,
      theme: plan.enableTheme ? restaurantTheme : null,
      logoUrl: restaurant.data.logoUrl ?? null
    },
    table: {
      id: table.data.id,
      name: table.data.name
    },
    guestInfo: guestInfo.data || {},
    menuItems: Object.values(uniqueCategories).sort(
      sortArrayOfObjects('ASC', 'sortOrder')
    )
  }

  return (
    <>
      {themeCss && (
        <style
          data-theme-custom
          dangerouslySetInnerHTML={{ __html: themeCss }}
        />
      )}
      <Menu data={menuData} />
    </>
  )
}
