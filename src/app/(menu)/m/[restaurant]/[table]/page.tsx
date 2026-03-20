/**
 * @fileoverview QR Code Menu Page
 *
 * Displays a restaurant's menu accessed via QR code table scanning.
 * Fetches restaurant, table, and menu data, validates plan features,
 * and organizes items by category for display.
 *
 * **Route:** `/m/[restaurant]/[table]`
 * - `[restaurant]`: Restaurant slug (URL-friendly identifier)
 * - `[table]`: Table slug for multi-table restaurants
 *
 * **Features:**
 * - Dynamic restaurant and table lookup via slugs
 * - Menu item fetching and category organization
 * - Plan-based feature enablement (ordering, payment)
 * - Category sorting by sortOrder
 * - Add-on group filtering (only shows groups with available add-ons)
 * - 404 handling for missing restaurants, tables, or menu items
 *
 * **Data Flow:**
 * 1. Parse restaurant and table slugs from URL
 * 2. Fetch restaurant, subscription plan, table, and menu items (parallel)
 * 3. Validate all data exists
 * 4. Group items by category and sort
 * 5. Build MenuData structure with feature flags
 * 6. Render Menu component
 *
 * @module app/(menu)/m/[restaurant]/[table]/page
 */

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

/**
 * QR Code Menu Page
 *
 * Server component that loads restaurant menu data and passes it to the Menu component.
 * Validates that restaurant exists, has an active subscription, and table is accessible.
 * Combines multiple data sources and organizes items by category with sorting.
 *
 * **Data Validation:**
 * - Restaurant must exist and have valid slug
 * - Restaurant owner must have active subscription plan
 * - Table must exist in the restaurant
 * - Menu items must exist and belong to categories
 * - Plan must enable ordering or payment features
 *
 * **Performance:**
 * Uses cached queries for restaurant, plan, table, and menu items to minimize
 * database queries while keeping data reasonably fresh.
 *
 * @param {Object} props - Page params
 * @param {Promise<{restaurant: string; table: string}>} props.params - Dynamic route segments
 * @param {string} props.params.restaurant - Restaurant slug identifier
 * @param {string} props.params.table - Table slug identifier
 * @returns {Promise<JSX.Element>} Menu component with loaded data
 * @throws Returns 404 if restaurant, table, or menu items not found
 */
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
