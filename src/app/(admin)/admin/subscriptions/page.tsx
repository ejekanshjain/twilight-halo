/**
 * @fileoverview Admin page for viewing all active subscriptions and billing.
 *
 * Displays subscription management overview showing all plans, users, statuses and billing cycles.
 * Helps admins monitor subscription health and renewals.
 *
 * **Features:**
 * - Filter by subscription status (Active, Canceled, Expired, etc.)
 * - Sort by user, plan, status, or period end date
 * - View current billing cycle information
 * - See cancellation status and pending cancellations
 * - Display plan name and user details
 * - Server-paginated results
 *
 * @module app/(admin)/admin/subscriptions/page
 */

'use client'

import { ColumnDef } from '@tanstack/react-table'
import { Repeat } from 'lucide-react'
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
import {
  getDistinctSubscriptionStatuses,
  getSubscriptions
} from '../../actions/subscriptions'

type Subscription = {
  id: string
  userId: string
  status: string
  currentPeriodStart: Date | string
  currentPeriodEnd: Date | string
  cancelAtPeriodEnd: boolean
  createdAt: Date
  userEmail: string | null
  userName: string | null
  planName: string | null
}

const filters: DataTableFilter[] = [
  {
    id: 'status',
    label: 'Status',
    action: getDistinctSubscriptionStatuses,
    queryKey: 'admin-distinct-subscription-statuses'
  }
]

const columns: ColumnDef<Subscription, any>[] = [
  {
    accessorKey: 'user',
    header: 'User',
    enableSorting: false,
    cell: ({ row }) => (
      <div className="flex flex-col">
        <span className="text-sm font-medium">
          {row.original.userName || '-'}
        </span>
        <span className="text-muted-foreground text-xs">
          {row.original.userEmail || '-'}
        </span>
      </div>
    )
  },
  {
    accessorKey: 'planName',
    header: 'Plan',
    enableSorting: false,
    cell: ({ row }) => (
      <span className="text-sm font-medium">
        {row.original.planName || '-'}
      </span>
    )
  },
  {
    accessorKey: 'status',
    header: 'Status',
    enableSorting: true,
    cell: ({ row }) => (
      <Badge
        variant={
          row.original.status === 'active'
            ? 'default'
            : row.original.status === 'canceled'
              ? 'destructive'
              : 'secondary'
        }
      >
        {row.original.status}
      </Badge>
    )
  },
  {
    accessorKey: 'currentPeriodEnd',
    header: 'Period End',
    enableSorting: true,
    cell: ({ row }) =>
      formatDate(new Date(row.original.currentPeriodEnd), { short: true })
  },
  {
    accessorKey: 'createdAt',
    header: 'Added',
    enableSorting: true,
    cell: ({ row }) => formatDate(row.original.createdAt, { short: true })
  }
]

export default function SubscriptionsPage() {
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
      | 'status'
      | 'createdAt'
      | 'currentPeriodStart'
      | 'currentPeriodEnd'
      | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined,
    filters: queryState.filters ?? undefined
  }

  const { data, isLoading } = useSafeActionQuery(
    'admin-subscriptions',
    getSubscriptions,
    params
  )

  return (
    <div className="space-y-6">
      <PageHeading
        title="Subscriptions"
        description="View and manage user subscriptions."
        icon={Repeat}
      />

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        searchPlaceholder="Search by user or plan..."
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
