'use client'

import { ColumnDef } from '@tanstack/react-table'
import { Star } from 'lucide-react'
import Link from 'next/link'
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
import { formatDate } from '~/lib/format-date'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { getReviews } from '../../../actions/reviews'
import { useRestaurantContext } from '../../_components/restaurant-context'

type Review = {
  id: string
  rating: number
  comment: string | null
  createdAt: Date
  salesOrderId: string
  orderNumber: string | null
  customerName: string | null
}

const filters: DataTableFilter[] = [
  {
    id: 'rating',
    label: 'Rating',
    options: [
      { label: '5 Stars', value: '5' },
      { label: '4 Stars', value: '4' },
      { label: '3 Stars', value: '3' },
      { label: '2 Stars', value: '2' },
      { label: '1 Star', value: '1' }
    ]
  }
]

export default function ReviewsPage() {
  const { id: restaurantId, timezone } = useRestaurantContext()

  const columns: ColumnDef<Review, any>[] = [
    {
      accessorKey: 'order',
      header: 'Order',
      enableSorting: false,
      cell: ({ row }) =>
        row.original.orderNumber ? (
          <Link
            href={`/app/${restaurantId}/orders/${row.original.salesOrderId}`}
            className="font-medium hover:underline"
          >
            #{row.original.orderNumber}
          </Link>
        ) : (
          <span className="text-muted-foreground">-</span>
        )
    },
    {
      accessorKey: 'customerName',
      header: 'Customer',
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm">{row.original.customerName || '-'}</span>
      )
    },
    {
      accessorKey: 'rating',
      header: 'Rating',
      enableSorting: true,
      cell: ({ row }) => (
        <div className="flex items-center gap-1">
          <span className="font-medium">{row.original.rating}</span>
          <Star className="fill-warning text-warning h-4 w-4" />
        </div>
      )
    },
    {
      accessorKey: 'comment',
      header: 'Comment',
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground line-clamp-2 max-w-100 text-sm">
          {row.original.comment || (
            <span className="italic">No comment provided</span>
          )}
        </span>
      )
    },
    {
      accessorKey: 'createdAt',
      header: 'Reviewed On',
      enableSorting: true,
      cell: ({ row }) =>
        formatDate(row.original.createdAt, { short: true, timeZone: timezone })
    }
  ]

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
      'createdAt' | 'rating' | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined,
    filters: queryState.filters ?? undefined
  }

  const { data, isLoading } = useSafeActionQuery(
    `reviews-${restaurantId}`,
    getReviews,
    params
  )

  return (
    <div className="space-y-6">
      <PageHeading
        title="Reviews"
        description="Ratings and reviews left by customers on their completed orders."
        icon={Star}
      />

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        initialSearch={params.search}
        searchPlaceholder="Search by comment, order #, or customer…"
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
