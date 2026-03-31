import { ListTree, Plus } from 'lucide-react'
import { notFound } from 'next/navigation'
import { PageHeading } from '~/components/page-heading'
import { Button } from '~/components/ui/button'
import { getCategoriesAction } from '../../../actions/categories'
import { getRestaurantByIdCached } from '../../../actions/restaurants'
import { CategoryList } from './_components/category-list'
import { UpsertCategoryDialog } from './_components/upsert-category-dialog'

export default async function CategoriesPage(props: {
  params: Promise<{ restaurantId: string }>
}) {
  const { restaurantId } = await props.params

  const [restaurant, categories] = await Promise.all([
    getRestaurantByIdCached(restaurantId),
    getCategoriesAction(restaurantId)
  ])

  if (!restaurant.data) {
    return notFound()
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeading
        title="Categories"
        description="Manage your menu categories and their display order."
        icon={ListTree}
      >
        <UpsertCategoryDialog restaurantId={restaurantId}>
          <Button>
            <Plus className="mr-2 h-4 w-4" />
            Add Category
          </Button>
        </UpsertCategoryDialog>
      </PageHeading>

      <CategoryList
        restaurantId={restaurantId}
        initialData={categories.data || []}
      />
    </div>
  )
}
