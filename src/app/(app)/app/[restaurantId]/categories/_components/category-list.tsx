'use client'

import { useQueryClient } from '@tanstack/react-query'
import { ColumnDef } from '@tanstack/react-table'
import { Edit2, MoreHorizontal, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { DataTable } from '~/components/data-table'
import { Button } from '~/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '~/components/ui/dropdown-menu'
import { deleteCategoryAction } from '../../../../actions/categories'
import { UpsertCategoryDialog } from './upsert-category-dialog'

interface CategoryListProps {
  restaurantId: string
  initialData: any[]
}

export function CategoryList({ restaurantId, initialData }: CategoryListProps) {
  const queryClient = useQueryClient()

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this category?')) return

    try {
      const result = await deleteCategoryAction(id)
      if (result?.serverError) {
        toast.error(result.serverError)
        return
      }
      toast.success('Category deleted successfully')
      queryClient.invalidateQueries({
        queryKey: [`categories-${restaurantId}`]
      })
    } catch (error) {
      toast.error('Failed to delete category')
    }
  }

  const columns: ColumnDef<any>[] = [
    {
      accessorKey: 'name',
      header: 'Name',
      cell: ({ row }) => (
        <div className="text-foreground font-medium">
          {row.getValue('name')}
        </div>
      )
    },
    {
      accessorKey: 'description',
      header: 'Description',
      cell: ({ row }) => (
        <div className="text-muted-foreground max-w-[300px] truncate">
          {row.getValue('description') || '-'}
        </div>
      )
    },
    {
      accessorKey: 'sortOrder',
      header: 'Sort Order',
      cell: ({ row }) => (
        <div className="text-muted-foreground">{row.getValue('sortOrder')}</div>
      )
    },
    {
      id: 'actions',
      cell: ({ row }) => {
        const category = row.original

        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-8 w-8 p-0">
                <span className="sr-only">Open menu</span>
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <UpsertCategoryDialog
                restaurantId={restaurantId}
                category={category}
              >
                <DropdownMenuItem onSelect={e => e.preventDefault()}>
                  <Edit2 className="mr-2 h-4 w-4" />
                  Edit
                </DropdownMenuItem>
              </UpsertCategoryDialog>
              <DropdownMenuItem
                className="text-destructive"
                onClick={() => handleDelete(category.id)}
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
        searchPlaceholder="Search categories..."
      />
    </div>
  )
}
