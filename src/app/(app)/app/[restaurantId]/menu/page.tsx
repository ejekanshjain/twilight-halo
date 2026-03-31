import { Plus, UtensilsCrossed } from 'lucide-react'
import { notFound } from 'next/navigation'
import { PageHeading } from '~/components/page-heading'
import { Button } from '~/components/ui/button'
import { getCategoriesAction } from '../../../actions/categories'
import { getMenuItemsAction } from '../../../actions/menu'
import { getRestaurantByIdCached } from '../../../actions/restaurants'
import { MenuItemList } from './_components/menu-item-list'
import { UpsertMenuItemDialog } from './_components/upsert-menu-item-dialog'

export default async function MenuPage(props: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await props.params

  const [restaurant, items, categories] = await Promise.all([
    getRestaurantByIdCached(restaurantId),
    getMenuItemsAction(restaurantId),
    getCategoriesAction(restaurantId)
  ])

  if (!restaurant.data) {
    return notFound()
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeading
        title="Menu Items"
        description="Manage your menu items, prices, and availability."
        icon={UtensilsCrossed}
      >
        <UpsertMenuItemDialog
          restaurantId={restaurantId}
          categories={categories?.data || []}
        >
          <Button size="sm">
            <Plus className="mr-2 h-4 w-4" />
            Add Item
          </Button>
        </UpsertMenuItemDialog>
      </PageHeading>

      <MenuItemList
        restaurantId={restaurantId}
        initialData={items.data || []}
        categories={categories.data || []}
      />
    </div>
  )
}
