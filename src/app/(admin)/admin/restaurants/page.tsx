'use client'

import { Store } from 'lucide-react'
import {
  parseAsInteger,
  parseAsJson,
  parseAsString,
  useQueryStates
} from 'nuqs'
import { DataTable, type DataTableColumnDef } from '~/components/data-table'
import { SortOrderEnum } from '~/components/data-table/enum'
import { DataTableFilter } from '~/components/data-table/types'
import { PageHeading } from '~/components/page-heading'
import { Badge } from '~/components/ui/badge'
import { getCountry, isCountryCode } from '~/lib/country'
import { formatDate } from '~/lib/format-date'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import {
  getDistinctCities,
  getDistinctCountries,
  getRestaurants
} from '../../actions/restaurants'
import { AssignPlanDialog } from './_components/assign-plan-dialog'

type Restaurant = {
  id: string
  name: string
  slug: string
  phone: string | null
  email: string | null
  city: string
  state: string | null
  country: string
  enableOrdering: boolean
  enablePayment: boolean
  plan: {
    id: string
    name: string
    code: string
  } | null
  createdAt: Date
}

const filters: DataTableFilter[] = [
  {
    id: 'city',
    label: 'City',
    action: getDistinctCities,
    queryKey: 'admin-distinct-cities'
  },
  {
    id: 'country',
    label: 'Country',
    action: getDistinctCountries,
    queryKey: 'admin-distinct-countries'
  },
  {
    id: 'enableOrdering',
    label: 'Ordering',
    options: [
      { label: 'Enabled', value: true },
      { label: 'Disabled', value: false }
    ]
  },
  {
    id: 'enablePayment',
    label: 'Payment',
    options: [
      { label: 'Enabled', value: true },
      { label: 'Disabled', value: false }
    ]
  }
]

const columns: DataTableColumnDef<Restaurant>[] = [
  {
    accessorKey: 'name',
    header: 'Restaurant',
    enableSorting: true,
    cell: ({ row }) => (
      <div className="flex flex-col">
        <span className="text-sm font-medium">{row.original.name}</span>
        <span className="text-muted-foreground font-mono text-xs">
          {row.original.slug}
        </span>
      </div>
    )
  },
  {
    accessorKey: 'email',
    header: 'Contact',
    enableSorting: true,
    cell: ({ row }) => (
      <div className="flex flex-col">
        {row.original.email && (
          <span className="text-sm">{row.original.email}</span>
        )}
        {row.original.phone && (
          <span className="text-muted-foreground text-xs">
            {row.original.phone}
          </span>
        )}
      </div>
    )
  },
  {
    accessorKey: 'city',
    header: 'Location',
    enableSorting: false,
    cell: ({ row }) => (
      <div className="flex flex-col">
        <span className="text-sm">{row.original.city}</span>
        <span className="text-muted-foreground text-xs">
          {row.original.state ? `${row.original.state}, ` : ''}
          {isCountryCode(row.original.country)
            ? getCountry(row.original.country).name
            : row.original.country}
        </span>
      </div>
    )
  },
  {
    accessorKey: 'enableOrdering',
    header: 'Ordering',
    enableSorting: false,
    cell: ({ row }) => (
      <Badge variant={row.original.enableOrdering ? 'success' : 'secondary'}>
        {row.original.enableOrdering ? 'Enabled' : 'Disabled'}
      </Badge>
    )
  },
  {
    accessorKey: 'enablePayment',
    header: 'Payment',
    enableSorting: false,
    cell: ({ row }) => (
      <Badge variant={row.original.enablePayment ? 'success' : 'secondary'}>
        {row.original.enablePayment ? 'Enabled' : 'Disabled'}
      </Badge>
    )
  },
  {
    accessorKey: 'plan',
    header: 'Plan',
    enableSorting: false,
    cell: ({ row }) => (
      <div className="flex items-center gap-2">
        <Badge variant={row.original.plan ? 'secondary' : 'outline'}>
          {row.original.plan?.name ?? 'Unassigned'}
        </Badge>
        <AssignPlanDialog
          restaurantId={row.original.id}
          restaurantName={row.original.name}
          currentPlanId={row.original.plan?.id ?? null}
        />
      </div>
    )
  },
  {
    accessorKey: 'createdAt',
    header: 'Added',
    enableSorting: true,
    cell: ({ row }) => formatDate(row.original.createdAt, { short: true })
  }
]

export default function RestaurantsPage() {
  const [queryState, setQueryState] = useQueryStates({
    page: parseAsInteger.withDefault(1),
    limit: parseAsInteger.withDefault(10),
    sortBy: parseAsString,
    sortOrder: parseAsString,
    search: parseAsString,
    filters: parseAsJson(v => v as Record<string, (string | boolean)[]>)
  })

  const params = {
    page: queryState.page,
    limit: queryState.limit,
    sortBy: (queryState.sortBy ?? undefined) as
      'name' | 'email' | 'createdAt' | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined,
    filters: queryState.filters ?? undefined
  }

  const { data, isLoading } = useSafeActionQuery(
    'admin-restaurants',
    getRestaurants,
    params
  )

  return (
    <div className="space-y-6">
      <PageHeading
        title="Restaurants"
        description="View and manage all restaurants registered on the platform."
        icon={Store}
      />

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        initialSearch={params.search}
        searchPlaceholder="Search restaurants by name, email, or slug…"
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
    </div>
  )
}
