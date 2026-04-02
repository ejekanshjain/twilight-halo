'use client'

import { ListTree, Plus, Loader2 } from 'lucide-react'
import { PageHeading } from '~/components/page-heading'
import { Button } from '~/components/ui/button'
import { getCategoriesAction } from '../../../actions/categories'
import { CategoryList } from './_components/category-list'
import { UpsertCategoryDialog } from './_components/upsert-category-dialog'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { use } from 'react'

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
        <div className="flex h-64 items-center justify-center rounded-xl border border-dashed border-gray-200 bg-white/50">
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
