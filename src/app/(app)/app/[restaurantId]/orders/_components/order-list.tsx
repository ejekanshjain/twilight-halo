'use client'

import { ColumnDef } from '@tanstack/react-table'
import { format } from 'date-fns'
import { Eye } from 'lucide-react'
import { useState } from 'react'
import { DataTable } from '~/components/data-table'
import { Button } from '~/components/ui/button'
import { OrderDetailsSheet } from './order-details-sheet'

interface OrderListProps {
  restaurantId: string
  initialData: any[]
}

export function OrderList({ initialData }: OrderListProps) {
  const [selectedOrder, setSelectedOrder] = useState<any | null>(null)

  const columns: ColumnDef<any>[] = [
    {
      accessorKey: 'orderNumber',
      header: 'Order #',
      cell: ({ row }) => (
        <div className="text-primary font-mono font-bold">
          {row.getValue('orderNumber')}
        </div>
      )
    },
    {
      accessorKey: 'table.name',
      header: 'Table',
      cell: ({ row }) => (
        <div className="text-foreground font-medium">
          {row.original.table?.name || 'N/A'}
        </div>
      )
    },
    {
      id: 'customer',
      header: 'Customer',
      cell: ({ row }) => {
        const order = row.original
        return (
          <div className="flex flex-col">
            <div className="text-foreground font-medium">
              {order.customerName}
            </div>
            <div className="text-muted-foreground text-xs">
              {order.customerPhone}
            </div>
          </div>
        )
      }
    },
    {
      id: 'items',
      header: 'Items',
      cell: ({ row }) => {
        const order = row.original
        const items = order.items || []
        const itemCount = items.reduce(
          (acc: number, item: any) => acc + item.quantity,
          0
        )
        return (
          <div className="text-muted-foreground">
            {itemCount} {itemCount === 1 ? 'item' : 'items'}
          </div>
        )
      }
    },
    {
      accessorKey: 'createdAt',
      header: 'Placed At',
      cell: ({ row }) => (
        <div className="text-muted-foreground">
          {format(new Date(row.getValue('createdAt')), 'MMM d, h:mm a')}
        </div>
      )
    },
    {
      accessorKey: 'total',
      header: 'Total',
      cell: ({ row }) => (
        <div className="text-foreground font-bold">
          ${parseFloat(row.getValue('total')).toFixed(2)}
        </div>
      )
    },
    {
      id: 'actions',
      cell: ({ row }) => {
        const order = row.original
        return (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setSelectedOrder(order)}
            className="h-8 w-8 p-0"
          >
            <Eye className="h-4 w-4" />
            <span className="sr-only">View Details</span>
          </Button>
        )
      }
    }
  ]

  return (
    <div className="border-border bg-card rounded-xl border p-1 shadow-sm">
      <DataTable
        columns={columns}
        data={initialData}
        enableSearch
        searchPlaceholder="Search orders..."
      />

      <OrderDetailsSheet
        order={selectedOrder}
        open={!!selectedOrder}
        onOpenChange={open => !open && setSelectedOrder(null)}
      />
    </div>
  )
}
