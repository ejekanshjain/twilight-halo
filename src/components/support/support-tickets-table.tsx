'use client'

import { ColumnDef } from '@tanstack/react-table'
import { Eye, Plus, Ticket } from 'lucide-react'
import Link from 'next/link'
import {
  parseAsInteger,
  parseAsJson,
  parseAsString,
  useQueryStates
} from 'nuqs'
import {
  getAdminSupportTicketsAction,
  getMySupportTicketsAction
} from '~/app/actions/support-tickets'
import { DataTable } from '~/components/data-table'
import { SortOrderEnum } from '~/components/data-table/enum'
import { DataTableFilter } from '~/components/data-table/types'
import { PageHeading } from '~/components/page-heading'
import { Button } from '~/components/ui/button'
import { formatDate } from '~/lib/format-date'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { CreateSupportTicketDialog } from './create-support-ticket-dialog'
import {
  SupportPriorityBadge,
  SupportStatusBadge,
  supportPriorityOptions,
  supportStatusOptions
} from './support-ticket-shared'

type SupportTicket = {
  id: string
  ticketNumber: string
  subject: string
  status: string
  priority: string | null
  createdAt: Date
  resolvedAt: Date | null
  userId: string | null
  userName: string | null
  userEmail: string | null
}

const filters: DataTableFilter[] = [
  {
    id: 'status',
    label: 'Status',
    options: supportStatusOptions.map(option => ({
      label: option.label,
      value: option.value
    }))
  },
  {
    id: 'priority',
    label: 'Priority',
    options: supportPriorityOptions.map(option => ({
      label: option.label,
      value: option.value
    }))
  }
]

export function SupportTicketsTable({
  mode,
  basePath
}: {
  mode: 'app' | 'admin'
  basePath: string
}) {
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
      | 'ticketNumber'
      | 'subject'
      | 'status'
      | 'priority'
      | 'createdAt'
      | 'resolvedAt'
      | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined,
    filters: queryState.filters ?? undefined
  }

  const { data, isLoading } = useSafeActionQuery(
    `${mode}-support-tickets`,
    mode === 'admin' ? getAdminSupportTicketsAction : getMySupportTicketsAction,
    params
  )

  const columns: ColumnDef<SupportTicket, any>[] = [
    {
      accessorKey: 'ticketNumber',
      header: 'Ticket #',
      enableSorting: true,
      cell: ({ row }) => (
        <span className="font-mono text-sm">{row.original.ticketNumber}</span>
      )
    },
    {
      accessorKey: 'subject',
      header: mode === 'admin' ? 'Subject & User' : 'Subject',
      enableSorting: true,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="line-clamp-1 text-sm font-medium">
            {row.original.subject}
          </span>
          {mode === 'admin' ? (
            <span className="text-muted-foreground text-xs">
              {row.original.userName || row.original.userEmail || 'Anonymous'}
            </span>
          ) : null}
        </div>
      )
    },
    {
      accessorKey: 'status',
      header: 'Status',
      enableSorting: true,
      cell: ({ row }) => <SupportStatusBadge status={row.original.status} />
    },
    {
      accessorKey: 'priority',
      header: 'Priority',
      enableSorting: true,
      cell: ({ row }) => (
        <SupportPriorityBadge priority={row.original.priority} />
      )
    },
    {
      accessorKey: 'createdAt',
      header: 'Created',
      enableSorting: true,
      cell: ({ row }) => formatDate(row.original.createdAt, { short: true })
    },
    {
      id: 'actions',
      cell: ({ row }) => (
        <Button asChild variant="ghost" size="icon" className="h-8 w-8">
          <Link href={`${basePath}/${row.original.id}`}>
            <Eye className="h-4 w-4" />
            <span className="sr-only">View ticket</span>
          </Link>
        </Button>
      )
    }
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title={mode === 'admin' ? 'Support Cases' : 'Support Tickets'}
        description={
          mode === 'admin'
            ? 'View, respond to, and manage customer support conversations.'
            : 'Track your support requests and continue conversations with the team.'
        }
        icon={Ticket}
      >
        {mode === 'app' ? (
          <CreateSupportTicketDialog redirectBasePath={basePath}>
            <Button size="sm">
              <Plus className="mr-2 h-4 w-4" />
              New Ticket
            </Button>
          </CreateSupportTicketDialog>
        ) : null}
      </PageHeading>

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        initialSearch={params.search}
        searchPlaceholder={
          mode === 'admin'
            ? 'Search by ticket #, subject or user...'
            : 'Search by ticket # or subject...'
        }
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
