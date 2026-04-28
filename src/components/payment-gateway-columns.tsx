'use client'

import { ColumnDef } from '@tanstack/react-table'
import { DataTableFilter } from '~/components/data-table/types'
import { Badge } from '~/components/ui/badge'
import { formatDate } from '~/lib/format-date'
import type { PaymentGatewayIntegration } from '~/lib/payment-gateway-validation'

export type PaymentGatewayRow = {
  id: string
  name: string
  integration: PaymentGatewayIntegration
  isActive: boolean
  createdAt: Date
  configId: string
}

export const paymentGatewayStatusColor = (isActive: boolean) =>
  isActive ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive'

export const paymentGatewayFilters: DataTableFilter[] = [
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
      { label: 'Stripe', value: 'Stripe' },
      { label: 'Razorpay', value: 'Razorpay' },
      { label: 'Test', value: 'Test' }
    ]
  }
]

export const paymentGatewayBaseColumns: ColumnDef<PaymentGatewayRow>[] = [
  {
    accessorKey: 'name',
    header: 'Gateway',
    enableSorting: true,
    cell: ({ row }) => (
      <div className="flex flex-col">
        <span className="text-sm font-medium">{row.original.name}</span>
        <span className="text-muted-foreground text-xs">
          {row.original.configId}
        </span>
      </div>
    )
  },
  {
    accessorKey: 'integration',
    header: 'Integration',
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
      <Badge
        variant="secondary"
        className={`border-0 font-normal ${paymentGatewayStatusColor(row.original.isActive)}`}
      >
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
