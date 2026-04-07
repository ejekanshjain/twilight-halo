'use client'

import { useQueryClient } from '@tanstack/react-query'
import { ColumnDef } from '@tanstack/react-table'
import { Edit2, MoreHorizontal, QrCode, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { DataTable } from '~/components/data-table'
import { Badge } from '~/components/ui/badge'
import { Button } from '~/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import { deleteTableAction } from '../../../../actions/tables'
import { QRCodeDialog } from './qr-code-dialog'
import { UpsertTableDialog } from './upsert-table-dialog'

interface TableListProps {
  restaurantId: string
  restaurant: { slug: string; name: string } | undefined
  initialData: any[]
}

const statusColor = (status: boolean) => {
  return status
    ? 'bg-success/15 text-success'
    : 'bg-destructive/15 text-destructive'
}

export function TableList({
  restaurantId,
  restaurant,
  initialData
}: TableListProps) {
  const queryClient = useQueryClient()

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this table?')) return

    try {
      const result = await deleteTableAction(id)
      if (result?.serverError) {
        toast.error(result.serverError)
        return
      }
      toast.success('Table deleted successfully')
      queryClient.invalidateQueries({ queryKey: [`tables-${restaurantId}`] })
    } catch (error) {
      toast.error('Failed to delete table')
    }
  }

  const columns: ColumnDef<any>[] = [
    {
      accessorKey: 'name',
      header: 'Table Name',
      cell: ({ row }) => (
        <span className="text-foreground font-medium">
          {row.getValue('name')}
        </span>
      )
    },
    {
      accessorKey: 'capacity',
      header: 'Capacity',
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.getValue('capacity')} persons
        </span>
      )
    },
    {
      accessorKey: 'slug',
      header: 'Slug/Identifier',
      cell: ({ row }) => (
        <code className="bg-muted text-foreground rounded px-1 py-0.5 text-xs">
          {row.getValue('slug')}
        </code>
      )
    },
    {
      accessorKey: 'isActive',
      header: 'Status',
      cell: ({ row }) => {
        const isActive = row.getValue('isActive') as boolean
        return (
          <Badge
            variant="secondary"
            className={`border-0 font-normal capitalize ${statusColor(isActive)}`}
          >
            {isActive ? 'Active' : 'Inactive'}
          </Badge>
        )
      }
    },
    {
      id: 'actions',
      cell: ({ row }) => {
        const table = row.original

        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0">
                <span className="sr-only">Open menu</span>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <QRCodeDialog restaurant={restaurant} table={table}>
                <DropdownMenuItem onSelect={e => e.preventDefault()}>
                  <QrCode className="mr-2 h-4 w-4" />
                  Show QR Code
                </DropdownMenuItem>
              </QRCodeDialog>
              <UpsertTableDialog restaurantId={restaurantId} table={table}>
                <DropdownMenuItem onSelect={e => e.preventDefault()}>
                  <Edit2 className="mr-2 h-4 w-4" />
                  Edit
                </DropdownMenuItem>
              </UpsertTableDialog>
              <DropdownMenuItem
                className="text-destructive"
                onClick={() => handleDelete(table.id)}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Delete
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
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
        searchPlaceholder="Search tables..."
      />
    </div>
  )
}
