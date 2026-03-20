/**
 * @fileoverview Admin page for configuring payment gateway integrations.
 *
 * Manages global payment gateway settings for the platform.
 * Allows admins to view and configure Stripe and Razorpay integrations.
 *
 * **Features:**
 * - Search by gateway name
 * - Filter by active/inactive status
 * - Filter by integration provider (Stripe, Razorpay)
 * - Sort by name, provider, or creation date
 * - Display integration mode
 * - Status indicators
 * - Server-paginated results
 *
 * **Columns:**
 * - Gateway name
 * - Integration provider (Stripe/Razorpay)
 * - Active/Inactive status badge
 * - Creation date
 *
 * @module app/(admin)/admin/settings/payment-gateways/page
 */

'use client'

import { ColumnDef } from '@tanstack/react-table'
import { CreditCard } from 'lucide-react'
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
import { getPaymentGateways } from '../../../actions/payment-gateways'

type PaymentGateway = {
  id: string
  name: string
  integration: string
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
  },
  {
    id: 'integration',
    label: 'Integration',
    options: [
      { label: 'Stripe', value: 'stripe' },
      { label: 'Razorpay', value: 'razorpay' }
    ]
  }
]

const columns: ColumnDef<PaymentGateway, any>[] = [
  {
    accessorKey: 'name',
    header: 'Gateway Name',
    enableSorting: true,
    cell: ({ row }) => (
      <span className="text-sm font-medium">{row.original.name}</span>
    )
  },
  {
    accessorKey: 'integration',
    header: 'Integration Mode',
    enableSorting: true,
    cell: ({ row }) => (
      <span className="capitalize">{row.original.integration}</span>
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

export default function PaymentGatewaysPage() {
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
      | 'name'
      | 'createdAt'
      | 'integration'
      | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined,
    filters: queryState.filters ?? undefined
  }

  const { data, isLoading } = useSafeActionQuery(
    'admin-payment-gateways',
    getPaymentGateways,
    params
  )

  return (
    <div className="space-y-6">
      <PageHeading
        title="Payment Gateways"
        description="View and manage available payment gateways."
        icon={CreditCard}
      />

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        searchPlaceholder="Search payment gateways..."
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
