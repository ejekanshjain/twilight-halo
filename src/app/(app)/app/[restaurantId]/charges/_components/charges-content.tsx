'use client'

import { useQueryClient } from '@tanstack/react-query'
import { Edit2, MoreHorizontal, Plus, Receipt, Trash2 } from 'lucide-react'
import { parseAsInteger, parseAsString, useQueryStates } from 'nuqs'
import { useState } from 'react'
import { DataTable, type DataTableColumnDef } from '~/components/data-table'
import { SortOrderEnum } from '~/components/data-table/enum'
import { PageHeading } from '~/components/page-heading'
import {
  AlertDialog,
  AlertDialogAction,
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
import {
  CHARGE_APPLY_LABELS,
  CHARGE_TYPE_LABELS,
  chargeValueLabel
} from '~/lib/charges-domain'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { toastIfActionFailed, toastSuccessMessage } from '~/lib/toast-message'
import {
  deleteChargeAction,
  getChargesAction
} from '../../../../actions/charges'
import { useRestaurantContext } from '../../../_components/restaurant-context'
import { UpsertChargeDialog, type ChargeForEdit } from './upsert-charge-dialog'

type ChargeRow = ChargeForEdit & {
  taxClass: { id: string; name: string } | null
}

type SortKey = 'name' | 'type' | 'isActive' | 'sortOrder' | 'createdAt'

export function ChargesContent() {
  const { id: restaurantId, currencyCode } = useRestaurantContext()
  const [deleting, setDeleting] = useState<ChargeRow | null>(null)

  const [queryState, setQueryState] = useQueryStates({
    page: parseAsInteger.withDefault(1),
    limit: parseAsInteger.withDefault(10),
    sortBy: parseAsString,
    sortOrder: parseAsString,
    search: parseAsString
  })

  const params = {
    restaurantId,
    page: queryState.page,
    limit: queryState.limit,
    sortBy: (queryState.sortBy ?? undefined) as SortKey | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined
  }

  const { data, isLoading, refetch } = useSafeActionQuery(
    `charges-${restaurantId}`,
    getChargesAction,
    params
  )

  const queryClient = useQueryClient()

  const confirmDelete = async () => {
    if (!deleting) return
    const result = await deleteChargeAction({
      id: deleting.id,
      restaurantId
    })
    setDeleting(null)
    if (toastIfActionFailed(result)) return
    toastSuccessMessage('Charge deleted')
    void refetch()
    void queryClient.invalidateQueries({
      queryKey: [`orderable-charges-${restaurantId}`]
    })
  }

  const appliesTo = (charge: ChargeRow) => {
    const sources = [
      charge.autoApplyQr && 'Guest orders',
      charge.autoApplyStaff && 'Staff orders'
    ].filter(Boolean)
    return sources.length ? sources.join(', ') : 'Added by staff'
  }

  const columns: DataTableColumnDef<ChargeRow>[] = [
    {
      accessorKey: 'name',
      header: 'Charge',
      enableSorting: true,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-sm font-medium">{row.original.name}</span>
          <span className="text-muted-foreground line-clamp-1 text-xs">
            {row.original.description || 'No description'}
          </span>
        </div>
      )
    },
    {
      accessorKey: 'type',
      header: 'Amount',
      enableSorting: true,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-sm">
            {chargeValueLabel(row.original, currencyCode)}
          </span>
          <span className="text-muted-foreground text-xs">
            {row.original.type === 'percentage'
              ? `On ${CHARGE_APPLY_LABELS[row.original.apply].toLowerCase()}`
              : CHARGE_TYPE_LABELS.flat}
          </span>
        </div>
      )
    },
    {
      id: 'taxClass',
      header: 'Tax',
      enableSorting: false,
      cell: ({ row }) => row.original.taxClass?.name ?? 'No tax'
    },
    {
      id: 'appliesTo',
      header: 'Applies To',
      enableSorting: false,
      cell: ({ row }) => appliesTo(row.original)
    },
    {
      accessorKey: 'isActive',
      header: 'Status',
      enableSorting: true,
      cell: ({ row }) => (
        <Badge
          variant="secondary"
          className={`border-0 font-normal ${
            row.original.isActive
              ? 'bg-success/15 text-success'
              : 'bg-destructive/15 text-destructive'
          }`}
        >
          {row.original.isActive ? 'Active' : 'Inactive'}
        </Badge>
      )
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
            <UpsertChargeDialog
              restaurantId={restaurantId}
              currencyCode={currencyCode}
              charge={row.original}
            >
              <DropdownMenuItem onSelect={event => event.preventDefault()}>
                <Edit2 className="mr-2 h-4 w-4" />
                Edit
              </DropdownMenuItem>
            </UpsertChargeDialog>
            <DropdownMenuItem
              className="text-destructive"
              onClick={() => setDeleting(row.original)}
            >
              <Trash2 className="mr-2 h-4 w-4" />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      )
    }
  ]

  return (
    <div className="space-y-6">
      <PageHeading
        title="Charges"
        description="Service charges and fees that orders pay on top of their items."
        icon={Receipt}
      >
        <UpsertChargeDialog
          restaurantId={restaurantId}
          currencyCode={currencyCode}
        >
          <Button size="sm">
            <Plus className="mr-2 h-4 w-4" />
            Add Charge
          </Button>
        </UpsertChargeDialog>
      </PageHeading>

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        initialSearch={params.search}
        searchPlaceholder="Search charges by name or description…"
        manualPagination
        manualSorting
        pageIndex={params.page - 1}
        pageSize={params.limit}
        activeFilters={{}}
        onParamsChange={({ page, limit, sortBy, sortOrder, search }) =>
          setQueryState({
            page,
            limit,
            sortBy: sortBy ?? null,
            sortOrder: sortOrder ?? null,
            search: search ?? null
          })
        }
      />

      <AlertDialog
        open={!!deleting}
        onOpenChange={next => !next && setDeleting(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Charge?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes {deleting?.name} from the list. Orders and invoices
              that already include it keep it. To stop offering it but keep it
              listed, edit it and turn off <strong>Active</strong>.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Charge</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={confirmDelete}>
              Delete Charge
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
