'use client'

import { ColumnDef } from '@tanstack/react-table'
import { format } from 'date-fns'
import { Eye, ShoppingBag } from 'lucide-react'
import {
  parseAsInteger,
  parseAsJson,
  parseAsString,
  useQueryStates
} from 'nuqs'
import { useState } from 'react'
import { DataTable } from '~/components/data-table'
import { SortOrderEnum } from '~/components/data-table/enum'
import { DataTableFilter } from '~/components/data-table/types'
import { PageHeading } from '~/components/page-heading'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { formatCurrency } from '~/lib/format-currency'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { getOrdersAction } from '../../../actions/orders'
import { useRestaurantContext } from '../../components/restaurant-context'
import { OrderDetailsSheet } from './_components/order-details-sheet'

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

export default function OrdersPage() {
  const { id: restaurantId, currencyCode } = useRestaurantContext()
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)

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
      | 'orderNumber'
      | 'createdAt'
      | 'total'
      | undefined,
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
    }
  ]

  const columns: ColumnDef<Order>[] = [
    {
      accessorKey: 'orderNumber',
      header: 'Order #',
      enableSorting: true,
      cell: ({ row }) => (
        <span className="text-primary font-mono font-semibold">
          {row.original.orderNumber}
        </span>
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
            {row.original.customerPhone || 'No phone'}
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
      cell: ({ row }) => formatCurrency(currencyCode, row.original.total)
    },
    {
      accessorKey: 'createdAt',
      header: 'Placed At',
      enableSorting: true,
      cell: ({ row }) =>
        format(new Date(row.original.createdAt), 'MMM d, h:mm a')
    },
    {
      id: 'actions',
      cell: ({ row }) => (
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          onClick={() => setSelectedOrder(row.original)}
        >
          <Eye className="h-4 w-4" />
          <span className="sr-only">View details</span>
        </Button>
      )
    }
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Orders"
        description="Track incoming orders, customer details, and fulfillment status."
        icon={ShoppingBag}
      />

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        searchPlaceholder="Search orders by number, customer, or phone..."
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

      <OrderDetailsSheet
        order={selectedOrder}
        open={!!selectedOrder}
        onOpenChange={open => {
          if (!open) {
            setSelectedOrder(null)
          }
        }}
      />
    </div>
  )
}
