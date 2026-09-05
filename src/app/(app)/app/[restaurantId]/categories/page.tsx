'use client'

import { useQueryClient } from '@tanstack/react-query'
import { Edit2, ListTree, MoreHorizontal, Plus, Trash2 } from 'lucide-react'
import {
  parseAsInteger,
  parseAsJson,
  parseAsString,
  useQueryStates
} from 'nuqs'
import { DataTable, type DataTableColumnDef } from '~/components/data-table'
import { SortOrderEnum } from '~/components/data-table/enum'
import { PageHeading } from '~/components/page-heading'
import { Button } from '~/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import { formatDate } from '~/lib/format-date'
import { isManagerRole } from '~/lib/rbac'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { toastIfActionFailed, toastSuccessMessage } from '~/lib/toast-message'
import {
  deleteCategoryAction,
  getCategoriesAction
} from '../../../actions/categories'
import { useRestaurantContext } from '../../_components/restaurant-context'
import { UpsertCategoryDialog } from './_components/upsert-category-dialog'

type Category = {
  id: string
  restaurantId: string
  name: string
  description: string | null
  imageUrl: string | null
  sortOrder: number
  createdAt: Date
}

export default function CategoriesPage() {
  const { id: restaurantId, timezone, role } = useRestaurantContext()
  const canManage = isManagerRole(role)
  const queryClient = useQueryClient()

  const [queryState, setQueryState] = useQueryStates({
    page: parseAsInteger.withDefault(1),
    limit: parseAsInteger.withDefault(10),
    sortBy: parseAsString,
    sortOrder: parseAsString,
    search: parseAsString,
    filters: parseAsJson(v => v as Record<string, (string | boolean)[]>)
  })

  const params = {
    restaurantId,
    page: queryState.page,
    limit: queryState.limit,
    sortBy: (queryState.sortBy ?? undefined) as
      'name' | 'sortOrder' | 'createdAt' | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined
  }

  const { data, isLoading, refetch } = useSafeActionQuery(
    `categories-${restaurantId}`,
    getCategoriesAction,
    params
  )

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this category?')) return

    const result = await deleteCategoryAction({ id, restaurantId })

    if (toastIfActionFailed(result)) return

    toastSuccessMessage('Category deleted successfully')
    void refetch()
    queryClient.invalidateQueries({
      queryKey: [`menu-category-options-${restaurantId}`]
    })
  }

  const columns: DataTableColumnDef<Category>[] = [
    {
      accessorKey: 'name',
      header: 'Category',
      enableSorting: true,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-sm font-medium">{row.original.name}</span>
          <span className="text-muted-foreground line-clamp-1 text-xs">
            {row.original.description || 'No description'}
          </span>
        </div>
      )
    },
    {
      accessorKey: 'sortOrder',
      header: 'Sort Order',
      enableSorting: true
    },
    {
      accessorKey: 'createdAt',
      header: 'Added',
      enableSorting: true,
      cell: ({ row }) =>
        formatDate(row.original.createdAt, { short: true, timeZone: timezone })
    },
    ...(canManage
      ? [
          {
            id: 'actions',
            cell: ({ row }: { row: { original: Category } }) => (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8">
                    <MoreHorizontal className="h-4 w-4" />
                    <span className="sr-only">Open actions</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <UpsertCategoryDialog
                    restaurantId={restaurantId}
                    category={row.original}
                  >
                    <DropdownMenuItem
                      onSelect={event => event.preventDefault()}
                    >
                      <Edit2 className="mr-2 h-4 w-4" />
                      Edit
                    </DropdownMenuItem>
                  </UpsertCategoryDialog>
                  <DropdownMenuItem
                    className="text-destructive"
                    onClick={() => handleDelete(row.original.id)}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )
          } satisfies DataTableColumnDef<Category>
        ]
      : [])
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Categories"
        description={
          canManage
            ? 'Manage your menu categories, order, and grouping.'
            : 'Browse menu categories, order, and grouping.'
        }
        icon={ListTree}
      >
        {canManage ? (
          <UpsertCategoryDialog restaurantId={restaurantId}>
            <Button size="sm">
              <Plus className="mr-2 h-4 w-4" />
              Add category
            </Button>
          </UpsertCategoryDialog>
        ) : null}
      </PageHeading>

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        initialSearch={params.search}
        searchPlaceholder="Search categories by name or description…"
        manualPagination
        manualSorting
        pageIndex={params.page - 1}
        pageSize={params.limit}
        activeFilters={{}}
        onParamsChange={({ page, limit, sortBy, sortOrder, search }) =>
          setQueryState({
            page,
            limit,
            sortBy: sortBy ?? null,
            sortOrder: sortOrder ?? null,
            search: search ?? null,
            filters: null
          })
        }
      />
    </div>
  )
}
