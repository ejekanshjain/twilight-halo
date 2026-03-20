/**
 * @fileoverview Admin page for viewing and managing customer support tickets.
 *
 * Displays all support tickets submitted by users for technical issues and support requests.
 * Shows ticket number, subject, status, priority, and resolution timeline.
 *
 * **Features:**
 * - Filter by ticket status (Open, In Progress, Waiting, Resolved, Closed)
 * - Filter by priority (Low, Medium, High, Urgent)
 * - Sort by ticket number, subject, or creation date
 * - View ticket details and user information
 * - Display resolution/closure dates
 * - Server-paginated results
 *
 * @module app/(admin)/admin/support-tickets/page
 */

'use client'

import { ColumnDef } from '@tanstack/react-table'
import { Ticket } from 'lucide-react'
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
import { getSupportTickets } from '../../actions/support-tickets'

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
    options: [
      { label: 'Open', value: 'open' },
      { label: 'In Progress', value: 'in_progress' },
      { label: 'Waiting', value: 'waiting' },
      { label: 'Resolved', value: 'resolved' },
      { label: 'Closed', value: 'closed' }
    ]
  },
  {
    id: 'priority',
    label: 'Priority',
    options: [
      { label: 'Low', value: 'low' },
      { label: 'Medium', value: 'medium' },
      { label: 'High', value: 'high' },
      { label: 'Urgent', value: 'urgent' }
    ]
  }
]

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
    header: 'Subject & User',
    enableSorting: true,
    cell: ({ row }) => (
      <div className="flex flex-col">
        <span className="line-clamp-1 text-sm font-medium">
          {row.original.subject}
        </span>
        <span className="text-muted-foreground text-xs">
          {row.original.userName || row.original.userEmail || 'Anonymous'}
        </span>
      </div>
    )
  },
  {
    accessorKey: 'status',
    header: 'Status',
    enableSorting: true,
    cell: ({ row }) => {
      const statusMap: Record<
        string,
        'default' | 'secondary' | 'destructive' | 'outline'
      > = {
        open: 'default',
        in_progress: 'secondary',
        waiting: 'outline',
        resolved: 'secondary',
        closed: 'outline'
      }

      return (
        <Badge variant={statusMap[row.original.status] || 'default'}>
          {row.original.status
            .replace('_', ' ')
            .replace(/\b\w/g, c => c.toUpperCase())}
        </Badge>
      )
    }
  },
  {
    accessorKey: 'priority',
    header: 'Priority',
    enableSorting: true,
    cell: ({ row }) => {
      if (!row.original.priority) return '-'

      const priorityMap: Record<
        string,
        'default' | 'secondary' | 'destructive' | 'outline'
      > = {
        low: 'outline',
        medium: 'secondary',
        high: 'default',
        urgent: 'destructive'
      }

      return (
        <Badge variant={priorityMap[row.original.priority] || 'default'}>
          {row.original.priority.charAt(0).toUpperCase() +
            row.original.priority.slice(1)}
        </Badge>
      )
    }
  },
  {
    accessorKey: 'createdAt',
    header: 'Created',
    enableSorting: true,
    cell: ({ row }) => formatDate(row.original.createdAt, { short: true })
  }
]

export default function SupportTicketsPage() {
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
    'admin-support-tickets',
    getSupportTickets,
    params
  )

  return (
    <div className="space-y-6">
      <PageHeading
        title="Support Tickets"
        description="View and manage user support requests and tickets."
        icon={Ticket}
      />

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        searchPlaceholder="Search by ticket #, subject or user..."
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
