'use client'

import { BadgePercent, Edit2, MoreHorizontal, Plus, Trash2 } from 'lucide-react'
import { parseAsInteger, parseAsString, useQueryStates } from 'nuqs'
import { DataTable, type DataTableColumnDef } from '~/components/data-table'
import { SortOrderEnum } from '~/components/data-table/enum'
import { PageHeading } from '~/components/page-heading'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import { formatDate } from '~/lib/format-date'
import { money } from '~/lib/money'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { toastIfActionFailed, toastSuccessMessage } from '~/lib/toast-message'
import {
  deleteTaxClassAction,
  getTaxClassesAction
} from '../../../../actions/tax-classes'
import { useRestaurantContext } from '../../../_components/restaurant-context'
import { UpsertTaxClassDialog } from './upsert-tax-class-dialog'

type TaxRate = {
  id: string
  name: string
  rate: string
  priority: number
}

type TaxClass = {
  id: string
  restaurantId: string
  name: string
  description: string | null
  isDefault: boolean
  includedInPrice: boolean
  isActive: boolean
  createdAt: Date
  rates: TaxRate[]
}

function formatRateSummary(rates: TaxRate[]) {
  if (!rates.length) return '-'

  const total = rates
    .reduce((sum, r) => sum.add(money(r.rate)), money(0))
    .toString()

  const rateCount = rates.length
  const suffix = rateCount === 1 ? 'rate' : 'rates'

  return `${total}% (${rateCount} ${suffix})`
}

export function TaxClassesContent() {
  const { id: restaurantId, timezone } = useRestaurantContext()

  const [queryState, setQueryState] = useQueryStates({
    page: parseAsInteger.withDefault(1),
    limit: parseAsInteger.withDefault(10),
    sortBy: parseAsString,
    sortOrder: parseAsString,
    search: parseAsString
  })

  const params = {
    restaurantId,
    page: queryState.page,
    limit: queryState.limit,
    sortBy: (queryState.sortBy ?? undefined) as
      'name' | 'isDefault' | 'includedInPrice' | 'createdAt' | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined
  }

  const { data, isLoading, refetch } = useSafeActionQuery(
    `tax-classes-${restaurantId}`,
    getTaxClassesAction,
    params
  )

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this tax class?')) return

    const result = await deleteTaxClassAction({ id, restaurantId })

    if (toastIfActionFailed(result)) return

    toastSuccessMessage('Tax class deleted successfully')
    void refetch()
  }

  const columns: DataTableColumnDef<TaxClass>[] = [
    {
      accessorKey: 'name',
      header: 'Tax Class',
      enableSorting: true,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{row.original.name}</span>
            {row.original.isDefault && (
              <Badge variant="secondary" className="border-0 font-normal">
                Default
              </Badge>
            )}
          </div>
          <span className="text-muted-foreground line-clamp-1 text-xs">
            {row.original.description || 'No description'}
          </span>
        </div>
      )
    },
    {
      id: 'rates',
      header: 'Rates',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-sm">
            {formatRateSummary(row.original.rates)}
          </span>
          <span className="text-muted-foreground text-xs">
            {row.original.rates.length} total
          </span>
        </div>
      )
    },
    {
      accessorKey: 'isActive',
      header: 'Status',
      enableSorting: false,
      cell: ({ row }) => (
        <Badge
          variant="secondary"
          className={`border-0 font-normal ${
            row.original.isActive
              ? 'bg-success/15 text-success'
              : 'bg-destructive/15 text-destructive'
          }`}
        >
          {row.original.isActive ? 'Active' : 'Inactive'}
        </Badge>
      )
    },
    {
      accessorKey: 'includedInPrice',
      header: 'Pricing',
      enableSorting: true,
      cell: ({ row }) => (
        <Badge variant="outline" className="font-normal">
          {row.original.includedInPrice ? 'Inclusive' : 'Exclusive'}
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
    {
      id: 'actions',
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <MoreHorizontal className="h-4 w-4" />
              <span className="sr-only">Open actions</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <UpsertTaxClassDialog
              restaurantId={restaurantId}
              taxClass={row.original}
            >
              <DropdownMenuItem onSelect={event => event.preventDefault()}>
                <Edit2 className="mr-2 h-4 w-4" />
                Edit
              </DropdownMenuItem>
            </UpsertTaxClassDialog>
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
    }
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Tax Classes"
        description="Create tax classes and set the tax rates applied to taxable items."
        icon={BadgePercent}
      >
        <UpsertTaxClassDialog restaurantId={restaurantId}>
          <Button size="sm">
            <Plus className="mr-2 h-4 w-4" />
            Add Tax Class
          </Button>
        </UpsertTaxClassDialog>
      </PageHeading>

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        initialSearch={params.search}
        searchPlaceholder="Search tax classes by name or description…"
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
            search: search ?? null
          })
        }
      />
    </div>
  )
}
