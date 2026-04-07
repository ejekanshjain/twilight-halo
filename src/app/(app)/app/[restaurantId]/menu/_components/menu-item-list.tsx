'use client'

import { useQueryClient } from '@tanstack/react-query'
import { ColumnDef } from '@tanstack/react-table'
import { Edit2, MoreHorizontal, Trash2 } from 'lucide-react'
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
import { deleteMenuItemAction } from '../../../../actions/menu'
import { UpsertMenuItemDialog } from './upsert-menu-item-dialog'

interface MenuItemListProps {
  restaurantId: string
  initialData: any[]
  categories: any[]
}

const statusColor = (status: string) => {
  switch (status) {
    case 'active':
      return 'bg-success/15 text-success'
    case 'draft':
      return 'bg-muted text-muted-foreground'
    case 'archived':
      return 'bg-destructive/15 text-destructive'
    default:
      return 'bg-muted text-muted-foreground'
  }
}

const typeColor = (type: string) => {
  switch (type) {
    case 'veg':
      return 'bg-success/10 text-success border-success/30'
    case 'non_veg':
      return 'bg-destructive/10 text-destructive border-destructive/30'
    case 'egg':
      return 'bg-warning/10 text-warning border-warning/30'
    case 'vegan':
      return 'bg-info/10 text-info border-info/30'
    default:
      return 'bg-muted/50 text-muted-foreground border-border'
  }
}

export function MenuItemList({
  restaurantId,
  initialData,
  categories
}: MenuItemListProps) {
  const queryClient = useQueryClient()

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this menu item?')) return

    try {
      const result = await deleteMenuItemAction(id)
      if (result?.serverError) {
        toast.error(result.serverError)
        return
      }
      toast.success('Item deleted successfully')
      queryClient.invalidateQueries({
        queryKey: [`menu-items-${restaurantId}`]
      })
    } catch (error) {
      toast.error('Failed to delete item')
    }
  }

  const columns: ColumnDef<any>[] = [
    {
      accessorKey: 'name',
      header: 'Item',
      cell: ({ row }) => (
        <div className="flex flex-col">
          <span className="text-foreground font-medium">
            {row.getValue('name')}
          </span>
          <span className="text-muted-foreground text-xs">
            {row.original.categoryName || 'No Category'}
          </span>
        </div>
      )
    },
    {
      accessorKey: 'price',
      header: 'Price',
      cell: ({ row }) => (
        <div className="text-foreground font-medium">
          ₹{row.getValue('price')}
        </div>
      )
    },
    {
      accessorKey: 'type',
      header: 'Type',
      cell: ({ row }) => {
        const type = row.getValue('type') as string
        return (
          <Badge
            variant="outline"
            className={`font-normal capitalize ${typeColor(type)}`}
          >
            {type.replace('_', '-')}
          </Badge>
        )
      }
    },
    {
      accessorKey: 'status',
      header: 'Status',
      cell: ({ row }) => {
        const status = row.getValue('status') as string
        return (
          <Badge
            variant="secondary"
            className={`border-0 font-normal capitalize ${statusColor(status)}`}
          >
            {status}
          </Badge>
        )
      }
    },
    {
      id: 'actions',
      cell: ({ row }) => {
        const item = row.original

        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0">
                <span className="sr-only">Open menu</span>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <UpsertMenuItemDialog
                restaurantId={restaurantId}
                item={item}
                categories={categories}
              >
                <DropdownMenuItem onSelect={e => e.preventDefault()}>
                  <Edit2 className="mr-2 h-4 w-4" />
                  Edit
                </DropdownMenuItem>
              </UpsertMenuItemDialog>
              <DropdownMenuItem
                className="text-destructive"
                onClick={() => handleDelete(item.id)}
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
        searchPlaceholder="Search menu items..."
      />
    </div>
  )
}
