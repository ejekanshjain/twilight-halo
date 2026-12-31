'use client'

import { FileText, Plus } from 'lucide-react'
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
import { ShortcutHint, useAriaShortcut } from '~/components/keyboard'
import { PageHeading } from '~/components/page-heading'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import { formatCurrency } from '~/lib/format-currency'
import { formatDate } from '~/lib/format-date'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { getInvoicesAction } from '../../../../actions/invoices'
import { useRestaurantContext } from '../../../_components/restaurant-context'
import { CreateInvoiceDialog } from './create-invoice-dialog'

type InvoiceRow = {
  id: string
  invoiceNumber: string
  status: 'issued' | 'voided'
  settlementStatus: 'unpaid' | 'partially_paid' | 'paid'
  refundStatus: 'none' | 'partially_refunded' | 'fully_refunded'
  customerName: string
  customerPhone: string | null
  customerEmail: string | null
  tableName: string | null
  currencyCode: string
  total: string
  amountPaid: string
  amountRefunded: string
  issuedAt: Date
  voidedAt: Date | null
}

function settlementBadge(status: InvoiceRow['settlementStatus']) {
  switch (status) {
    case 'paid':
      return 'bg-success/15 text-success border-success/20'
    case 'partially_paid':
      return 'bg-warning/15 text-warning border-warning/20'
    case 'unpaid':
      return 'bg-muted text-muted-foreground border-border'
  }
}

function refundBadge(status: InvoiceRow['refundStatus']) {
  switch (status) {
    case 'fully_refunded':
      return 'bg-destructive/15 text-destructive border-destructive/20'
    case 'partially_refunded':
      return 'bg-warning/15 text-warning border-warning/20'
    default:
      return ''
  }
}

function statusBadge(status: InvoiceRow['status']) {
  return status === 'voided'
    ? 'bg-destructive/15 text-destructive border-destructive/20'
    : 'bg-info/15 text-info border-info/20'
}

function formatStatusLabel(value: string) {
  return value.replaceAll('_', ' ')
}

export function InvoicesClient() {
  const ariaShortcut = useAriaShortcut()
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
      'invoiceNumber' | 'issuedAt' | 'total' | 'amountPaid' | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined,
    filters: queryState.filters
      ? {
          status: queryState.filters.status as
            InvoiceRow['status'][] | undefined,
          settlementStatus: queryState.filters.settlementStatus as
            InvoiceRow['settlementStatus'][] | undefined,
          refundStatus: queryState.filters.refundStatus as
            InvoiceRow['refundStatus'][] | undefined
        }
      : undefined
  }

  const { data, isLoading, refetch } = useSafeActionQuery(
    `invoices-${restaurantId}`,
    getInvoicesAction,
    params
  )

  const filters: DataTableFilter[] = [
    {
      id: 'status',
      label: 'Status',
      options: [
        { label: 'Issued', value: 'issued' },
        { label: 'Voided', value: 'voided' }
      ]
    },
    {
      id: 'settlementStatus',
      label: 'Settlement',
      options: [
        { label: 'Unpaid', value: 'unpaid' },
        { label: 'Partially paid', value: 'partially_paid' },
        { label: 'Paid', value: 'paid' }
      ]
    },
    {
      id: 'refundStatus',
      label: 'Refunds',
      options: [
        { label: 'None', value: 'none' },
        { label: 'Partially refunded', value: 'partially_refunded' },
        { label: 'Fully refunded', value: 'fully_refunded' }
      ]
    }
  ]

  const columns: DataTableColumnDef<InvoiceRow>[] = [
    {
      accessorKey: 'invoiceNumber',
      header: 'Invoice #',
      enableSorting: true,
      cell: ({ row }) => (
        <Link
          href={`/app/${restaurantId}/invoices/${row.original.id}`}
          className="text-primary font-mono font-semibold hover:underline"
        >
          {row.original.invoiceNumber}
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
      id: 'tableName',
      header: 'Table',
      enableSorting: false,
      cell: ({ row }) => row.original.tableName || '-'
    },
    {
      accessorKey: 'status',
      header: 'Status',
      enableSorting: false,
      cell: ({ row }) => {
        const { status, settlementStatus, refundStatus } = row.original
        return (
          <div className="flex flex-wrap gap-1">
            <Badge variant="outline" className={statusBadge(status)}>
              {formatStatusLabel(status)}
            </Badge>
            {status === 'issued' && (
              <Badge
                variant="outline"
                className={settlementBadge(settlementStatus)}
              >
                {formatStatusLabel(settlementStatus)}
              </Badge>
            )}
            {refundStatus !== 'none' && (
              <Badge variant="outline" className={refundBadge(refundStatus)}>
                {formatStatusLabel(refundStatus)}
              </Badge>
            )}
          </div>
        )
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
      accessorKey: 'amountPaid',
      header: 'Paid (net)',
      enableSorting: true,
      cell: ({ row }) =>
        formatCurrency(
          row.original.currencyCode || currencyCode,
          row.original.amountPaid
        )
    },
    {
      accessorKey: 'issuedAt',
      header: 'Issued',
      enableSorting: true,
      cell: ({ row }) =>
        formatDate(row.original.issuedAt, {
          short: true,
          time: true,
          timeZone: timezone
        })
    }
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Invoices"
        description="Issue invoices, record payments and refunds, and track settlement."
        icon={FileText}
      >
        <CreateInvoiceDialog
          restaurantId={restaurantId}
          onCreated={() => refetch()}
        >
          <Button size="sm" aria-keyshortcuts={ariaShortcut('N')}>
            <Plus className="mr-2 h-4 w-4" />
            Create Invoice
            <ShortcutHint keys={['N']} />
          </Button>
        </CreateInvoiceDialog>
      </PageHeading>

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        initialSearch={params.search}
        searchPlaceholder="Search by invoice #, customer, phone, or email…"
        manualPagination
        manualSorting
        pageIndex={params.page - 1}
        pageSize={params.limit}
        filters={filters}
        activeFilters={
          (queryState.filters ?? {}) as Record<string, (string | boolean)[]>
        }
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
