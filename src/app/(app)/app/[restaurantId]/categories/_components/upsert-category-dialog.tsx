'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger
} from '~/components/ui/dialog'
import {
  Field,
  FieldContent,
  FieldError,
  FieldTitle
} from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import { Textarea } from '~/components/ui/textarea'
import { Button } from '~/components/ui/button'
import { upsertCategoryAction } from '../../../../actions/categories'
import {
  upsertCategorySchema,
  type UpsertCategoryForm
} from '../../../../actions/validation'

interface UpsertCategoryDialogProps {
  restaurantId: string
  category?: any // If provided, we're in "edit" mode
  children: React.ReactNode
}

export function UpsertCategoryDialog({
  restaurantId,
  category,
  children
}: UpsertCategoryDialogProps) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset
  } = useForm<UpsertCategoryForm>({
    resolver: zodResolver(upsertCategorySchema) as any,
    defaultValues: {
      id: category?.id,
      restaurantId: restaurantId,
      name: category?.name || '',
      description: category?.description || '',
      imageUrl: category?.imageUrl || '',
      sortOrder: category?.sortOrder ?? 0
    }
  })

  // Reset form when dialog opens/closes or category changes
  useEffect(() => {
    if (open) {
      reset({
        id: category?.id,
        restaurantId: restaurantId,
        name: category?.name || '',
        description: category?.description || '',
        imageUrl: category?.imageUrl || '',
        sortOrder: category?.sortOrder ?? 0
      })
    }
  }, [open, category, restaurantId, reset])

  async function onSubmit(values: UpsertCategoryForm) {
    try {
      const result = await upsertCategoryAction(values)

      if (result?.validationErrors) {
        toast.error('Please check your input.')
        return
      }

      if (result?.serverError) {
        toast.error(result.serverError)
        return
      }

      toast.success(
        category
          ? 'Category updated successfully'
          : 'Category created successfully'
      )
      setOpen(false)
      queryClient.invalidateQueries({ queryKey: [`categories-${restaurantId}`] })
    } catch (error) {
      toast.error('An unexpected error occurred.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>
            {category ? 'Edit Category' : 'Add New Category'}
          </DialogTitle>
          <DialogDescription>
            {category
              ? 'Update the details of your category here.'
              : 'Create a new category to group your menu items.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Field orientation="vertical">
            <FieldContent>
              <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                Name
              </FieldTitle>
              <Input
                placeholder="e.g. Starters, Main Course"
                {...register('name')}
                aria-invalid={!!errors.name}
              />
              <FieldError errors={[errors.name]} className="mt-1.5 text-[13px]" />
            </FieldContent>
          </Field>

          <Field orientation="vertical">
            <FieldContent>
              <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                Description (Optional)
              </FieldTitle>
              <Textarea
                placeholder="Briefly describe this category"
                className="resize-none"
                {...register('description')}
                aria-invalid={!!errors.description}
              />
              <FieldError
                errors={[errors.description]}
                className="mt-1.5 text-[13px]"
              />
            </FieldContent>
          </Field>

          <Field orientation="vertical">
            <FieldContent>
              <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                Image URL (Optional)
              </FieldTitle>
              <Input
                placeholder="https://..."
                {...register('imageUrl')}
                aria-invalid={!!errors.imageUrl}
              />
              <FieldError
                errors={[errors.imageUrl]}
                className="mt-1.5 text-[13px]"
              />
            </FieldContent>
          </Field>

          <Field orientation="vertical">
            <FieldContent>
              <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                Sort Order
              </FieldTitle>
              <Input
                type="number"
                {...register('sortOrder', { valueAsNumber: true })}
                aria-invalid={!!errors.sortOrder}
              />
              <FieldError
                errors={[errors.sortOrder]}
                className="mt-1.5 text-[13px]"
              />
            </FieldContent>
          </Field>

          <DialogFooter>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Save Category'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
