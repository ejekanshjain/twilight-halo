'use client'

import {
  Edit2,
  MoreHorizontal,
  Plus,
  SlidersHorizontal,
  Trash2,
  UtensilsCrossed
} from 'lucide-react'
import Link from 'next/link'
import {
  parseAsInteger,
  parseAsJson,
  parseAsString,
  useQueryStates
} from 'nuqs'
import { useState } from 'react'
import { DataTable, type DataTableColumnDef } from '~/components/data-table'
import { SortOrderEnum } from '~/components/data-table/enum'
import { DataTableFilter } from '~/components/data-table/types'
import { PageHeading } from '~/components/page-heading'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '~/components/ui/alert-dialog'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import { formatCurrency } from '~/lib/format-currency'
import { formatDate } from '~/lib/format-date'
import { isManagerRole } from '~/lib/rbac'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { toastIfActionFailed, toastSuccessMessage } from '~/lib/toast-message'
import { getCategoryOptionsAction } from '../../../actions/categories'
import { deleteMenuItemAction, getMenuItemsAction } from '../../../actions/menu'
import { getTaxClassOptionsAction } from '../../../actions/tax-classes'
import { useRestaurantContext } from '../../_components/restaurant-context'
import { UpsertMenuItemDialog } from './_components/upsert-menu-item-dialog'

type MenuItem = {
  id: string
  name: string
  description: string | null
  price: string
  compareAtPrice: string | null
  type: 'veg' | 'non_veg' | 'egg' | 'vegan'
  status: 'draft' | 'active' | 'archived'
  isAvailable: boolean
  isFeatured: boolean
  sortOrder: number
  categoryName: string | null
  categoryId: string | null
  isTaxable: boolean
  taxClassId: string | null
  createdAt: Date
}

const statusColor = (status: MenuItem['status']) => {
  switch (status) {
    case 'active':
      return 'bg-success/15 text-success'
    case 'draft':
      return 'bg-muted text-muted-foreground'
    case 'archived':
      return 'bg-destructive/15 text-destructive'
  }
}

const typeColor = (type: MenuItem['type']) => {
  switch (type) {
    case 'veg':
      return 'bg-success/10 text-success border-success/30'
    case 'non_veg':
      return 'bg-destructive/10 text-destructive border-destructive/30'
    case 'egg':
      return 'bg-warning/10 text-warning border-warning/30'
    case 'vegan':
      return 'bg-info/10 text-info border-info/30'
  }
}

export default function MenuPage() {
  const {
    id: restaurantId,
    currencyCode,
    timezone,
    role
  } = useRestaurantContext()
  const canManage = isManagerRole(role)
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string
    name: string
  } | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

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
      'name' | 'price' | 'sortOrder' | 'createdAt' | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined,
    filters: queryState.filters ?? undefined
  }

  const { data, isLoading, refetch } = useSafeActionQuery(
    `menu-items-${restaurantId}`,
    getMenuItemsAction,
    params
  )

  const { data: categories = [], isLoading: isCategoriesLoading } =
    useSafeActionQuery(
      `menu-category-options-${restaurantId}`,
      getCategoryOptionsAction,
      restaurantId,
      { staleTime: 5 * 60_000 }
    )

  const { data: taxClasses = [], isLoading: isTaxClassesLoading } =
    useSafeActionQuery(
      `tax-class-options-${restaurantId}`,
      getTaxClassOptionsAction,
      restaurantId,
      { staleTime: 5 * 60_000 }
    )

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return

    setIsDeleting(true)
    try {
      const result = await deleteMenuItemAction({
        id: deleteTarget.id,
        restaurantId
      })

      if (toastIfActionFailed(result)) return

      toastSuccessMessage('Item deleted successfully')
      setDeleteTarget(null)
      void refetch()
    } finally {
      setIsDeleting(false)
    }
  }

  const filters: DataTableFilter[] = [
    {
      id: 'categoryId',
      label: 'Category',
      options: categories.map(category => ({
        label: category.name,
        value: category.id
      }))
    },
    {
      id: 'type',
      label: 'Type',
      options: [
        { label: 'Veg', value: 'veg' },
        { label: 'Non-Veg', value: 'non_veg' },
        { label: 'Egg', value: 'egg' },
        { label: 'Vegan', value: 'vegan' }
      ]
    },
    {
      id: 'status',
      label: 'Status',
      options: [
        { label: 'Draft', value: 'draft' },
        { label: 'Active', value: 'active' },
        { label: 'Archived', value: 'archived' }
      ]
    },
    {
      id: 'isAvailable',
      label: 'Availability',
      options: [
        { label: 'Available', value: true },
        { label: 'Unavailable', value: false }
      ]
    }
  ]

  const columns: DataTableColumnDef<MenuItem>[] = [
    {
      accessorKey: 'name',
      header: 'Item',
      enableSorting: true,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-sm font-medium">{row.original.name}</span>
          <span className="text-muted-foreground text-xs">
            {row.original.categoryName || 'No category'}
          </span>
        </div>
      )
    },
    {
      accessorKey: 'price',
      header: 'Price',
      enableSorting: true,
      cell: ({ row }) => (
        <span className="inline-flex items-baseline gap-2 whitespace-nowrap">
          <span className="tabular-nums">
            {formatCurrency(currencyCode, row.original.price)}
          </span>
          {row.original.compareAtPrice ? (
            <span className="text-muted-foreground text-xs tabular-nums line-through">
              {formatCurrency(currencyCode, row.original.compareAtPrice)}
            </span>
          ) : null}
        </span>
      )
    },
    {
      accessorKey: 'type',
      header: 'Type',
      enableSorting: false,
      cell: ({ row }) => (
        <Badge
          variant="outline"
          className={`font-normal capitalize ${typeColor(row.original.type)}`}
        >
          {row.original.type.replace('_', '-')}
        </Badge>
      )
    },
    {
      accessorKey: 'status',
      header: 'Status',
      enableSorting: false,
      cell: ({ row }) => (
        <Badge
          variant="secondary"
          className={`border-0 font-normal capitalize ${statusColor(row.original.status)}`}
        >
          {row.original.status}
        </Badge>
      )
    },
    {
      accessorKey: 'isAvailable',
      header: 'Available',
      enableSorting: false,
      cell: ({ row }) => (
        <Badge
          variant="secondary"
          className={`border-0 font-normal ${
            row.original.isAvailable
              ? 'bg-success/15 text-success'
              : 'bg-muted text-muted-foreground'
          }`}
        >
          {row.original.isAvailable ? 'Yes' : 'No'}
        </Badge>
      )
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
            cell: ({ row }: { row: { original: MenuItem } }) => (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon" className="h-8 w-8">
                    <MoreHorizontal className="h-4 w-4" />
                    <span className="sr-only">Open actions</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <UpsertMenuItemDialog
                    restaurantId={restaurantId}
                    item={row.original}
                    categories={categories}
                    taxClasses={taxClasses}
                  >
                    <DropdownMenuItem
                      onSelect={event => event.preventDefault()}
                    >
                      <Edit2 className="mr-2 h-4 w-4" />
                      Edit
                    </DropdownMenuItem>
                  </UpsertMenuItemDialog>
                  <DropdownMenuItem asChild>
                    <Link
                      href={`/app/${restaurantId}/menu/${row.original.id}/add-ons`}
                    >
                      <SlidersHorizontal className="mr-2 h-4 w-4" />
                      Add-ons
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    className="text-destructive"
                    onClick={() =>
                      setDeleteTarget({
                        id: row.original.id,
                        name: row.original.name
                      })
                    }
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )
          } satisfies DataTableColumnDef<MenuItem>
        ]
      : [])
  ]

  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        title="Menu Items"
        description={
          canManage
            ? 'Manage menu items, categories, pricing, and availability.'
            : 'Browse menu items, categories, pricing, and availability.'
        }
        icon={UtensilsCrossed}
      >
        {canManage ? (
          <UpsertMenuItemDialog
            restaurantId={restaurantId}
            categories={categories}
            taxClasses={taxClasses}
          >
            <Button
              size="sm"
              disabled={isCategoriesLoading || isTaxClassesLoading}
            >
              <Plus className="mr-2 h-4 w-4" />
              Add item
            </Button>
          </UpsertMenuItemDialog>
        ) : null}
      </PageHeading>

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading || isCategoriesLoading || isTaxClassesLoading}
        totalCount={data?.[1]}
        enableSearch
        initialSearch={params.search}
        searchPlaceholder="Search menu items by name, description, or category…"
        manualPagination
        manualSorting
        pageIndex={params.page - 1}
        pageSize={params.limit}
        filters={filters}
        activeFilters={params.filters ?? {}}
        onParamsChange={({ page, limit, sortBy, sortOrder, search, filters }) =>
          setQueryState({
            page,
            limit,
            sortBy: sortBy ?? null,
            sortOrder: sortOrder ?? null,
            search: search ?? null,
            filters: filters ?? null
          })
        }
      />

      {canManage ? (
        <AlertDialog
          open={deleteTarget !== null}
          onOpenChange={open => {
            if (!open && !isDeleting) setDeleteTarget(null)
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Menu Item</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently deletes{' '}
                <span className="text-foreground font-medium">
                  {deleteTarget?.name}
                </span>
                . Guests will no longer see it on the menu. This cannot be
                undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>
                Cancel
              </AlertDialogCancel>
              <Button
                variant="destructive"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
              >
                {isDeleting ? 'Deleting…' : 'Delete item'}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </div>
  )
}
