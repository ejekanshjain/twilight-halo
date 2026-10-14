'use client'

import { ShoppingBag } from 'lucide-react'
import Link from 'next/link'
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
import { formatCurrency } from '~/lib/format-currency'
import { formatDate } from '~/lib/format-date'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import {
  SALES_ORDER_SOURCES,
  SALES_ORDER_SOURCE_LABELS,
  type SalesOrderSource,
  salesOrderSourceLabel
} from '~/lib/sales-order-source'
import { getOrdersAction } from '../../../../actions/orders'
import { useRestaurantContext } from '../../../_components/restaurant-context'

type OrderStatus = 'pending' | 'preparing' | 'ready' | 'completed' | 'cancelled'

type OrderItem = {
  id: string
  quantity: number
  total: string
  addOns: Array<{ id: string; addOnName: string; unitPrice: string }>
  discounts: Array<{ id: string }>
  taxRates: Array<{ id: string; name: string; rate: string }>
  itemName: string
  totalTax: string
}

type Order = {
  id: string
  restaurantId: string
  orderNumber: string
  customerName: string
  customerPhone: string | null
  customerEmail: string | null
  customerNotes: string | null
  status: OrderStatus
  source: SalesOrderSource
  currencyCode: string
  table: { name: string } | null
  items: OrderItem[]
  itemSubtotal: string
  total: string
  createdAt: Date
}

const statusColor = (status: OrderStatus) => {
  switch (status) {
    case 'pending':
      return 'bg-warning/15 text-warning border-warning/20'
    case 'preparing':
      return 'bg-info/15 text-info border-info/20'
    case 'ready':
      return 'bg-success/15 text-success border-success/20'
    case 'completed':
      return 'bg-muted text-muted-foreground border-border'
    case 'cancelled':
      return 'bg-destructive/15 text-destructive border-destructive/20'
  }
}

export function OrdersClient() {
  const { id: restaurantId, currencyCode, timezone } = useRestaurantContext()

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
      'orderNumber' | 'createdAt' | 'total' | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined,
    filters: queryState.filters ?? undefined
  }

  const { data, isLoading } = useSafeActionQuery(
    `orders-${restaurantId}`,
    getOrdersAction,
    params
  )

  const filters: DataTableFilter[] = [
    {
      id: 'status',
      label: 'Status',
      options: [
        { label: 'Pending', value: 'pending' },
        { label: 'Preparing', value: 'preparing' },
        { label: 'Ready', value: 'ready' },
        { label: 'Completed', value: 'completed' },
        { label: 'Cancelled', value: 'cancelled' }
      ]
    },
    {
      id: 'source',
      label: 'Source',
      options: SALES_ORDER_SOURCES.map(source => ({
        label: SALES_ORDER_SOURCE_LABELS[source],
        value: source
      }))
    }
  ]

  const columns: DataTableColumnDef<Order>[] = [
    {
      accessorKey: 'orderNumber',
      header: 'Order #',
      enableSorting: true,
      cell: ({ row }) => (
        <Link
          href={`/app/${restaurantId}/orders/${row.original.id}`}
          className="text-primary font-mono font-semibold hover:underline"
        >
          {row.original.orderNumber}
        </Link>
      )
    },
    {
      accessorKey: 'customerName',
      header: 'Customer',
      enableSorting: false,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-sm font-medium">
            {row.original.customerName}
          </span>
          <span className="text-muted-foreground text-xs">
            {row.original.customerPhone ||
              row.original.customerEmail ||
              'No contact details'}
          </span>
        </div>
      )
    },
    {
      id: 'table',
      header: 'Table',
      enableSorting: false,
      cell: ({ row }) => row.original.table?.name || 'N/A'
    },
    {
      accessorKey: 'source',
      header: 'Source',
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant="outline">
          {salesOrderSourceLabel(row.original.source)}
        </Badge>
      )
    },
    {
      accessorKey: 'status',
      header: 'Status',
      enableSorting: false,
      cell: ({ row }) => (
        <Badge variant="outline" className={statusColor(row.original.status)}>
          {row.original.status}
        </Badge>
      )
    },
    {
      id: 'items',
      header: 'Items',
      enableSorting: false,
      cell: ({ row }) => {
        const count = row.original.items.reduce(
          (total, item) => total + item.quantity,
          0
        )
        return `${count} ${count === 1 ? 'item' : 'items'}`
      }
    },
    {
      accessorKey: 'total',
      header: 'Total',
      enableSorting: true,
      cell: ({ row }) =>
        formatCurrency(
          row.original.currencyCode || currencyCode,
          row.original.total
        )
    },
    {
      accessorKey: 'createdAt',
      header: 'Placed At',
      enableSorting: true,
      cell: ({ row }) =>
        formatDate(row.original.createdAt, {
          short: true,
          time: true,
          timeZone: timezone
        })
    }
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Orders"
        description="Track incoming orders, customer details, source, and fulfillment status."
        icon={ShoppingBag}
      />

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        initialSearch={params.search}
        searchPlaceholder="Search orders by number, customer, phone, or email…"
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
