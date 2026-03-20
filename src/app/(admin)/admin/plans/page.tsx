/**
 * @fileoverview Admin page for managing subscription plans.
 *
 * Displays all available pricing plans that users can subscribe to.
 * Allows admins to view and manage plan details, pricing, and availability.
 *
 * **Features:**
 * - Filter by plan status (Active/Inactive)
 * - Sort by plan name or creation date
 * - View plan code, description, and status
 * - Display when plans were created
 * - Quick status indicator badges
 * - Server-paginated results
 *
 * @module app/(admin)/admin/plans/page
 */

'use client'

import { ColumnDef } from '@tanstack/react-table'
import { Package } from 'lucide-react'
import {
  parseAsInteger,
  parseAsJson,
  parseAsString,
  useQueryStates
} from 'nuqs'
import { DataTable } from '~/components/data-table'
import { SortOrderEnum } from '~/components/data-table/enum'
import { DataTableFilter } from '~/components/data-table/types'
import { PageHeading } from '~/components/page-heading'
import { Badge } from '~/components/ui/badge'
import { formatDate } from '~/lib/format-date'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { getPlans } from '../../actions/plans'

type Plan = {
  id: string
  name: string
  code: string
  description: string | null
  isActive: boolean
  createdAt: Date
}

const filters: DataTableFilter[] = [
  {
    id: 'isActive',
    label: 'Status',
    options: [
      { label: 'Active', value: true },
      { label: 'Inactive', value: false }
    ]
  }
]

const columns: ColumnDef<Plan, any>[] = [
  {
    accessorKey: 'name',
    header: 'Plan',
    enableSorting: true,
    cell: ({ row }) => (
      <div className="flex flex-col">
        <span className="text-sm font-medium">{row.original.name}</span>
        <span className="text-muted-foreground font-mono text-xs">
          {row.original.code}
        </span>
      </div>
    )
  },
  {
    accessorKey: 'description',
    header: 'Description',
    enableSorting: false,
    cell: ({ row }) => (
      <span className="text-muted-foreground line-clamp-1 text-sm">
        {row.original.description || '-'}
      </span>
    )
  },
  {
    accessorKey: 'isActive',
    header: 'Status',
    enableSorting: false,
    cell: ({ row }) => (
      <Badge variant={row.original.isActive ? 'default' : 'secondary'}>
        {row.original.isActive ? 'Active' : 'Inactive'}
      </Badge>
    )
  },
  {
    accessorKey: 'createdAt',
    header: 'Added',
    enableSorting: true,
    cell: ({ row }) => formatDate(row.original.createdAt, { short: true })
  }
]

export default function PlansPage() {
  const [queryState, setQueryState] = useQueryStates({
    page: parseAsInteger.withDefault(1),
    limit: parseAsInteger.withDefault(10),
    sortBy: parseAsString,
    sortOrder: parseAsString,
    search: parseAsString,
    filters: parseAsJson(v => v as Record<string, (string | boolean)[]>)
  })

  // Set timeout to avoid excessive re-fetching on rapid clear
  const params = {
    page: queryState.page,
    limit: queryState.limit,
    sortBy: (queryState.sortBy ?? undefined) as
      | 'name'
      | 'code'
      | 'createdAt'
      | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined,
    filters: queryState.filters ?? undefined
  }

  const { data, isLoading } = useSafeActionQuery(
    'admin-plans',
    getPlans,
    params
  )

  return (
    <div className="space-y-6">
      <PageHeading
        title="Plans"
        description="View and manage subscription plans."
        icon={Package}
      />

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        searchPlaceholder="Search plans by name or code..."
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
