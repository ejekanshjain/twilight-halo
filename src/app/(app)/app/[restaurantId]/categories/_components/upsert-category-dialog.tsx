'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Button } from '~/components/ui/button'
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
import { FileUpload } from '../../../../../../components/file-upload'
import { upsertCategoryAction } from '../../../../actions/categories'
import {
  upsertCategorySchema,
  type UpsertCategoryForm
} from '../../../../actions/categories.validation'

interface UpsertCategoryDialogProps {
  restaurantId: string
  category?: any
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
    reset,
    setValue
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

  // Seed the form once per open. `category` is a fresh identity on every
  // background refetch, so depending on it would reset each field back to the
  // stored values while the user is still typing.
  useEffect(() => {
    if (!open) return

    reset({
      id: category?.id,
      restaurantId: restaurantId,
      name: category?.name || '',
      description: category?.description || '',
      imageUrl: category?.imageUrl || '',
      sortOrder: category?.sortOrder ?? 0
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, category?.id, reset])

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
      queryClient.invalidateQueries({
        queryKey: [`categories-${restaurantId}`]
      })
    } catch (error) {
      toast.error('An unexpected error occurred.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-106.25">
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
              <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                Name
              </FieldTitle>
              <Input
                placeholder="e.g. Starters, Main Course"
                {...register('name')}
                aria-invalid={!!errors.name}
              />
              <FieldError
                errors={[errors.name]}
                className="mt-1.5 text-[13px]"
              />
            </FieldContent>
          </Field>

          <Field orientation="vertical">
            <FieldContent>
              <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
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

          <Field orientation="vertical" data-invalid={!!errors.imageUrl}>
            <FieldContent>
              <FieldTitle className="mb-1.5 flex w-full justify-between text-[13px] font-semibold">
                <span>Image</span>
                <span className="text-muted-foreground font-normal">
                  Optional
                </span>
              </FieldTitle>
              <FileUpload
                accept="image/*"
                restaurantId={restaurantId}
                currentUrl={category?.imageResolvedUrl}
                onClientUploadFinish={key => setValue('imageUrl', key ?? '')}
                className="w-28"
                sizes="112px"
              />
              <FieldError
                errors={[errors.imageUrl]}
                className="mt-1.5 text-[13px]"
              />
            </FieldContent>
          </Field>

          <Field orientation="vertical">
            <FieldContent>
              <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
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
              {isSubmitting ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
