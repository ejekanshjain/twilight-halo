'use client'

import { ColumnDef } from '@tanstack/react-table'
import { Edit2, MoreHorizontal, Trash2 } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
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
      return 'bg-green-100 text-green-700'
    case 'draft':
      return 'bg-gray-100 text-gray-700'
    case 'archived':
      return 'bg-red-100 text-red-700'
    default:
      return 'bg-gray-100 text-gray-700'
  }
}

const typeColor = (type: string) => {
  switch (type) {
    case 'veg':
      return 'bg-green-50 text-green-600 border-green-200'
    case 'non_veg':
      return 'bg-red-50 text-red-600 border-red-200'
    case 'egg':
      return 'bg-yellow-50 text-yellow-600 border-yellow-200'
    case 'vegan':
      return 'bg-emerald-50 text-emerald-600 border-emerald-200'
    default:
      return 'bg-gray-50 text-gray-600 border-gray-200'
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
      queryClient.invalidateQueries({ queryKey: [`menu-items-${restaurantId}`] })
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
          <span className="font-medium text-gray-900">{row.getValue('name')}</span>
          <span className="text-xs text-gray-500">{row.original.categoryName || 'No Category'}</span>
        </div>
      )
    },
    {
      accessorKey: 'price',
      header: 'Price',
      cell: ({ row }) => (
        <div className="text-gray-900 font-medium">₹{row.getValue('price')}</div>
      )
    },
    {
      accessorKey: 'type',
      header: 'Type',
      cell: ({ row }) => {
        const type = row.getValue('type') as string
        return (
          <Badge variant="outline" className={`capitalize font-normal ${typeColor(type)}`}>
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
          <Badge variant="secondary" className={`capitalize font-normal border-0 ${statusColor(status)}`}>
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
                className="text-red-600"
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
    <div className="rounded-xl border border-gray-200 bg-white p-1 shadow-sm">
      <DataTable
        columns={columns}
        data={initialData}
        enableSearch
        searchPlaceholder="Search menu items..."
      />
    </div>
  )
}
