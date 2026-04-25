'use client'

import { ColumnDef } from '@tanstack/react-table'
import {
  CreditCard,
  Edit2,
  MoreHorizontal,
  Plus,
  Power,
  PowerOff,
  Trash2
} from 'lucide-react'
import {
  parseAsInteger,
  parseAsJson,
  parseAsString,
  useQueryStates
} from 'nuqs'
import { toast } from 'sonner'
import { DataTable } from '~/components/data-table'
import { SortOrderEnum } from '~/components/data-table/enum'
import { DataTableFilter } from '~/components/data-table/types'
import { PageHeading } from '~/components/page-heading'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import { formatDate } from '~/lib/format-date'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import {
  deletePaymentGatewayAction,
  getPaymentGatewaysAction,
  setPaymentGatewayActiveAction,
  setPaymentGatewayInactiveAction
} from '../../../actions/payment-gateways'
import { useRestaurantContext } from '../../components/restaurant-context'
import { UpsertPaymentGatewayDialog } from './_components/upsert-payment-gateway-dialog'

type PaymentGatewayIntegration = 'Test' | 'Razorpay' | 'Stripe'

type PaymentGateway = {
  id: string
  restaurantId: string | null
  name: string
  integration: PaymentGatewayIntegration
  isActive: boolean
  createdAt: Date
  configId: string
}

const statusColor = (isActive: boolean) =>
  isActive ? 'bg-success/15 text-success' : 'bg-destructive/15 text-destructive'

export default function PaymentGatewaysPage() {
  const { id: restaurantId } = useRestaurantContext()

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
      | 'name'
      | 'createdAt'
      | 'integration'
      | undefined,
    sortOrder: (queryState.sortOrder ?? undefined) as SortOrderEnum | undefined,
    search: queryState.search ?? undefined,
    filters: queryState.filters ?? undefined
  }

  const { data, isLoading, refetch } = useSafeActionQuery(
    `payment-gateways-${restaurantId}`,
    getPaymentGatewaysAction,
    params
  )

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this payment gateway?'))
      return

    const result = await deletePaymentGatewayAction({ restaurantId, id })

    if (result?.serverError) {
      toast.error(result.serverError)
      return
    }

    toast.success('Payment gateway deleted')
    void refetch()
  }

  const handleActivate = async (id: string) => {
    const result = await setPaymentGatewayActiveAction({ restaurantId, id })

    if (result?.serverError) {
      toast.error(result.serverError)
      return
    }

    toast.success('Payment gateway activated')
    void refetch()
  }

  const handleDeactivate = async (id: string) => {
    const result = await setPaymentGatewayInactiveAction({ restaurantId, id })

    if (result?.serverError) {
      toast.error(result.serverError)
      return
    }

    toast.success('Payment gateway deactivated')
    void refetch()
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
        { label: 'Stripe', value: 'Stripe' },
        { label: 'Razorpay', value: 'Razorpay' },
        { label: 'Test', value: 'Test' }
      ]
    }
  ]

  const columns: ColumnDef<PaymentGateway>[] = [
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
      cell: ({ row }) => formatDate(row.original.createdAt, { short: true })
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
            <UpsertPaymentGatewayDialog
              restaurantId={restaurantId}
              gateway={row.original}
            >
              <DropdownMenuItem onSelect={e => e.preventDefault()}>
                <Edit2 className="mr-2 h-4 w-4" />
                Edit
              </DropdownMenuItem>
            </UpsertPaymentGatewayDialog>

            <DropdownMenuSeparator />

            {row.original.isActive ? (
              <DropdownMenuItem
                onClick={() => handleDeactivate(row.original.id)}
              >
                <PowerOff className="mr-2 h-4 w-4" />
                Set Inactive
              </DropdownMenuItem>
            ) : (
              <DropdownMenuItem onClick={() => handleActivate(row.original.id)}>
                <Power className="mr-2 h-4 w-4" />
                Set Active
              </DropdownMenuItem>
            )}

            <DropdownMenuSeparator />

            <DropdownMenuItem
              className="text-destructive"
              onClick={() => handleDelete(row.original.id)}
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
        title="Payment Gateways"
        description="Manage your restaurant payment gateway integrations."
        icon={CreditCard}
      >
        <UpsertPaymentGatewayDialog restaurantId={restaurantId}>
          <Button size="sm">
            <Plus className="mr-2 h-4 w-4" />
            Add Gateway
          </Button>
        </UpsertPaymentGatewayDialog>
      </PageHeading>

      <DataTable
        columns={columns}
        data={data?.[0]}
        isLoading={isLoading}
        totalCount={data?.[1]}
        enableSearch
        searchPlaceholder="Search gateways by name or integration..."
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
