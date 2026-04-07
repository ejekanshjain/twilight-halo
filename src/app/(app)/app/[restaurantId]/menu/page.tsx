'use client'

import { Loader2, Plus, UtensilsCrossed } from 'lucide-react'
import { use } from 'react'
import { PageHeading } from '~/components/page-heading'
import { Button } from '~/components/ui/button'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { getCategoriesAction } from '../../../actions/categories'
import { getMenuItemsAction } from '../../../actions/menu'
import { MenuItemList } from './_components/menu-item-list'
import { UpsertMenuItemDialog } from './_components/upsert-menu-item-dialog'

export default function MenuPage(props: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = use(props.params)

  const { data: menuItems, isLoading: isMenuLoading } = useSafeActionQuery(
    `menu-items-${restaurantId}`,
    getMenuItemsAction,
    restaurantId
  )

  const { data: categories, isLoading: isCategoriesLoading } =
    useSafeActionQuery(
      `categories-${restaurantId}`,
      getCategoriesAction,
      restaurantId
    )

  const isLoading = isMenuLoading || isCategoriesLoading

  return (
    <div className="flex flex-col gap-8">
      <PageHeading
        title="Menu Items"
        description="Manage your menu items, prices, and availability."
        icon={UtensilsCrossed}
      >
        <UpsertMenuItemDialog
          restaurantId={restaurantId}
          categories={categories || []}
        >
          <Button size="sm">
            <Plus className="mr-2 h-4 w-4" />
            Add Item
          </Button>
        </UpsertMenuItemDialog>
      </PageHeading>

      {isLoading ? (
        <div className="border-border bg-muted/30 flex h-64 items-center justify-center rounded-xl border border-dashed">
          <Loader2 className="text-muted-foreground h-8 w-8 animate-spin" />
        </div>
      ) : (
        <MenuItemList
          restaurantId={restaurantId}
          initialData={menuItems || []}
          categories={categories || []}
        />
      )}
    </div>
  )
}
