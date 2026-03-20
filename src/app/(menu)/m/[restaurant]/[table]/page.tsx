import { notFound } from 'next/navigation'
import { getMenuItemsCached } from '~/app/(menu)/actions/menu-items'
import {
  getCurrentPlanCached,
  getRestaurantBySlugCached
} from '~/app/(menu)/actions/restaurant'
import { getTableCached } from '~/app/(menu)/actions/table'
import { sortArrayOfObjects } from '~/lib/sort-array-of-objects'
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

  const [plan, table, menuItems] = await Promise.all([
    getCurrentPlanCached({
      userId: restaurant.data.ownerId
    }),
    getTableCached({
      restaurantId: restaurant.data.id,
      slug: params.table
    }),
    getMenuItemsCached({
      restaurantId: restaurant.data.id
    })
  ])

  if (!plan.data || !table.data || !menuItems.data?.length) return notFound()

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

  const menuData: MenuData = {
    restaurant: {
      id: restaurant.data.id,
      name: restaurant.data.name,
      currencyCode: restaurant.data.currencyCode,
      enableOrdering:
        plan.data.enableOrdering && restaurant.data.enableOrdering,
      enablePayment: plan.data.enablePayments && restaurant.data.enablePayment
    },
    table: {
      id: table.data.id,
      name: table.data.name
    },
    menuItems: Object.values(uniqueCategories).sort(
      sortArrayOfObjects('ASC', 'sortOrder')
    )
  }

  return <Menu data={menuData} />
}
