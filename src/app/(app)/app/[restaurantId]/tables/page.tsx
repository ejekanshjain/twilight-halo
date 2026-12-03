'use client'

import {
  Edit2,
  MoreHorizontal,
  Plus,
  QrCode,
  RefreshCw,
  TableProperties,
  Trash2
} from 'lucide-react'
import {
  parseAsInteger,
  parseAsJson,
  parseAsString,
  useQueryStates
} from 'nuqs'
import { useState } from 'react'
import { DataTable, type DataTableColumnDef } from '~/components/data-table'
import { SortOrderEnum } from '~/components/data-table/enum'
import { DataTableFilter } from '~/components/data-table/types'
import { PageHeading } from '~/components/page-heading'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle
} from '~/components/ui/alert-dialog'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import { formatDate } from '~/lib/format-date'
import { isManagerRole } from '~/lib/rbac'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { toastIfActionFailed, toastSuccessMessage } from '~/lib/toast-message'
import { getRestaurantById } from '../../../actions/restaurants'
import {
  deleteTableAction,
  getTablesAction,
  regenerateTableCodeAction
} from '../../../actions/tables'
import { useRestaurantContext } from '../../_components/restaurant-context'
import { QRCodeDialog } from './_components/qr-code-dialog'
import { UpsertTableDialog } from './_components/upsert-table-dialog'

type RestaurantSummary = {
  id: string
  name: string
  slug: string
  role: string
}

type Table = {
  id: string
  restaurantId: string
  name: string
  code: string
  capacity: number | null
  isActive: boolean
  createdAt: Date
}

const statusColor = (isActive: boolean) =>
  isActive ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive'

export default function TablesPage() {
  const { id: restaurantId, timezone, role, appOrigin } = useRestaurantContext()
  const canManage = isManagerRole(role)
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string
    name: string
  } | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [regenerateTarget, setRegenerateTarget] = useState<{
    id: string
    name: string
  } | null>(null)
  const [isRegenerating, setIsRegenerating] = useState(false)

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
      'name' | 'capacity' | 'createdAt' | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined,
    filters: queryState.filters ?? undefined
  }

  const { data, isLoading, refetch } = useSafeActionQuery(
    `tables-${restaurantId}`,
    getTablesAction,
    params
  )

  const { data: restaurant } = useSafeActionQuery(
    `restaurant-${restaurantId}`,
    getRestaurantById,
    restaurantId
  )

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return

    setIsDeleting(true)
    try {
      const result = await deleteTableAction({
        id: deleteTarget.id,
        restaurantId
      })

      if (toastIfActionFailed(result)) return

      toastSuccessMessage('Table deleted successfully')
      setDeleteTarget(null)
      void refetch()
    } finally {
      setIsDeleting(false)
    }
  }

  const handleConfirmRegenerate = async () => {
    if (!regenerateTarget) return

    setIsRegenerating(true)
    try {
      const result = await regenerateTableCodeAction({
        id: regenerateTarget.id,
        restaurantId
      })

      if (toastIfActionFailed(result)) return

      toastSuccessMessage(
        `${regenerateTarget.name} has a new link. Reprint its QR code.`
      )
      setRegenerateTarget(null)
      void refetch()
    } finally {
      setIsRegenerating(false)
    }
  }

  const filters: DataTableFilter[] = [
    {
      id: 'isActive',
      label: 'Status',
      options: [
        { label: 'Active', value: true },
        { label: 'Inactive', value: false }
      ]
    }
  ]

  const columns: DataTableColumnDef<Table>[] = [
    {
      accessorKey: 'name',
      header: 'Table',
      enableSorting: true,
      cell: ({ row }) => (
        <QRCodeDialog
          restaurant={restaurant as RestaurantSummary}
          table={row.original}
          appOrigin={appOrigin}
        >
          <button
            type="button"
            className="cursor-pointer text-left font-medium hover:underline"
          >
            {row.original.name}
          </button>
        </QRCodeDialog>
      )
    },
    {
      accessorKey: 'capacity',
      header: 'Capacity',
      enableSorting: true,
      cell: ({ row }) => `${row.original.capacity ?? '-'} persons`
    },
    {
      accessorKey: 'code',
      header: 'Link Code',
      enableSorting: false,
      cell: ({ row }) => (
        <code className="bg-muted rounded px-1.5 py-0.5 text-xs">
          {row.original.code}
        </code>
      )
    },
    {
      accessorKey: 'isActive',
      header: 'Status',
      enableSorting: false,
      cell: ({ row }) => (
        <Badge
          variant="secondary"
          className={`border-0 font-normal ${statusColor(row.original.isActive)}`}
        >
          {row.original.isActive ? 'Active' : 'Inactive'}
        </Badge>
      )
    },
    {
      accessorKey: 'createdAt',
      header: 'Added',
      enableSorting: true,
      cell: ({ row }) =>
        formatDate(row.original.createdAt, { short: true, timeZone: timezone })
    },
    {
      id: 'actions',
      cell: ({ row }) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <MoreHorizontal className="h-4 w-4" />
              <span className="sr-only">Open actions</span>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {canManage ? (
              <UpsertTableDialog
                restaurantId={restaurantId}
                table={row.original}
              >
                <DropdownMenuItem onSelect={event => event.preventDefault()}>
                  <Edit2 className="mr-2 h-4 w-4" />
                  Edit
                </DropdownMenuItem>
              </UpsertTableDialog>
            ) : null}
            <QRCodeDialog
              restaurant={restaurant as RestaurantSummary}
              table={row.original}
              appOrigin={appOrigin}
            >
              <DropdownMenuItem onSelect={event => event.preventDefault()}>
                <QrCode className="mr-2 h-4 w-4" />
                QR Code
              </DropdownMenuItem>
            </QRCodeDialog>
            {canManage ? (
              <DropdownMenuItem
                onClick={() =>
                  setRegenerateTarget({
                    id: row.original.id,
                    name: row.original.name
                  })
                }
              >
                <RefreshCw className="mr-2 h-4 w-4" />
                Generate New Link
              </DropdownMenuItem>
            ) : null}
            {canManage ? (
              <DropdownMenuItem
                className="text-destructive"
                onClick={() =>
                  setDeleteTarget({
                    id: row.original.id,
                    name: row.original.name
                  })
                }
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Delete
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      )
    }
  ]

  return (
    <div className="flex flex-col gap-6">
      <PageHeading
        title="Tables"
        description={
          canManage
            ? 'Manage table names, capacity, QR access, and availability.'
            : 'Browse tables, capacity, QR access, and availability.'
        }
        icon={TableProperties}
      >
        {canManage ? (
          <UpsertTableDialog restaurantId={restaurantId}>
            <Button size="sm">
              <Plus className="mr-2 h-4 w-4" />
              Add Table
            </Button>
          </UpsertTableDialog>
        ) : null}
      </PageHeading>

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        initialSearch={params.search}
        searchPlaceholder="Search tables by name…"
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

      {canManage ? (
        <AlertDialog
          open={deleteTarget !== null}
          onOpenChange={open => {
            if (!open && !isDeleting) setDeleteTarget(null)
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete Table</AlertDialogTitle>
              <AlertDialogDescription>
                This permanently deletes{' '}
                <span className="text-foreground font-medium">
                  {deleteTarget?.name}
                </span>
                . Its QR code will stop working. This cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeleting}>
                Cancel
              </AlertDialogCancel>
              <Button
                variant="destructive"
                disabled={isDeleting}
                onClick={() => void handleConfirmDelete()}
              >
                {isDeleting ? 'Deleting…' : 'Delete Table'}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}

      {canManage ? (
        <AlertDialog
          open={regenerateTarget !== null}
          onOpenChange={open => {
            if (!open && !isRegenerating) setRegenerateTarget(null)
          }}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Generate New Link</AlertDialogTitle>
              <AlertDialogDescription>
                <span className="text-foreground font-medium">
                  {regenerateTarget?.name}
                </span>{' '}
                gets a new menu link. The printed QR code stops working at once,
                including for guests who have the menu open. Print the new QR
                code before guests sit at this table.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isRegenerating}>
                Cancel
              </AlertDialogCancel>
              <Button
                disabled={isRegenerating}
                onClick={() => void handleConfirmRegenerate()}
              >
                {isRegenerating ? 'Generating…' : 'Generate New Link'}
              </Button>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      ) : null}
    </div>
  )
}
