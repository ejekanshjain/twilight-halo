'use client'

import { ListTree, Loader2, Plus } from 'lucide-react'
import { use } from 'react'
import { PageHeading } from '~/components/page-heading'
import { Button } from '~/components/ui/button'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { getCategoriesAction } from '../../../actions/categories'
import { CategoryList } from './_components/category-list'
import { UpsertCategoryDialog } from './_components/upsert-category-dialog'

export default function CategoriesPage(props: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = use(props.params)

  const { data: categories, isLoading } = useSafeActionQuery(
    `categories-${restaurantId}`,
    getCategoriesAction,
    restaurantId
  )

  return (
    <div className="flex flex-col gap-8">
      <PageHeading
        title="Categories"
        description="Manage your menu categories and their display order."
        icon={ListTree}
      >
        <UpsertCategoryDialog restaurantId={restaurantId}>
          <Button size="sm">
            <Plus className="mr-2 h-4 w-4" />
            Add Category
          </Button>
        </UpsertCategoryDialog>
      </PageHeading>

      {isLoading ? (
        <div className="border-border bg-muted/30 flex h-64 items-center justify-center rounded-xl border border-dashed">
          <Loader2 className="text-muted-foreground h-8 w-8 animate-spin" />
        </div>
      ) : (
        <CategoryList
          restaurantId={restaurantId}
          initialData={categories || []}
        />
      )}
    </div>
  )
}
