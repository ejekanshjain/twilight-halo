'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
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
import { Switch } from '~/components/ui/switch'
import { upsertTableAction } from '../../../../actions/tables'
import {
  upsertTableSchema,
  type UpsertTableForm
} from '../../../../actions/tables.validation'

interface UpsertTableDialogProps {
  restaurantId: string
  table?: any
  children: React.ReactNode
}

export function UpsertTableDialog({
  restaurantId,
  table,
  children
}: UpsertTableDialogProps) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
    setValue,
    control
  } = useForm<UpsertTableForm>({
    resolver: zodResolver(upsertTableSchema) as any,
    defaultValues: {
      id: table?.id,
      restaurantId: restaurantId,
      name: table?.name || '',
      capacity: table?.capacity ?? 4,
      slug: table?.slug || '',
      isActive: table?.isActive ?? true
    }
  })

  const isActive = useWatch({
    control,
    name: 'isActive',
    defaultValue: table?.isActive ?? true
  })

  // Seed the form once per open. `table` is a fresh identity on every
  // background refetch, so depending on it would reset each field back to the
  // stored values while the user is still typing.
  useEffect(() => {
    if (!open) return

    reset({
      id: table?.id,
      restaurantId: restaurantId,
      name: table?.name || '',
      capacity: table?.capacity ?? 4,
      slug: table?.slug || '',
      isActive: table?.isActive ?? true
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, table?.id, reset])

  async function onSubmit(values: UpsertTableForm) {
    try {
      const result = await upsertTableAction(values)

      if (result?.validationErrors) {
        toast.error('Please check your input.')
        return
      }

      if (result?.serverError) {
        toast.error(result.serverError)
        return
      }

      toast.success(
        table ? 'Table updated successfully' : 'Table created successfully'
      )
      setOpen(false)
      queryClient.invalidateQueries({ queryKey: [`tables-${restaurantId}`] })
    } catch (error) {
      toast.error('An unexpected error occurred.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="sm:max-w-125">
        <DialogHeader>
          <DialogTitle>{table ? 'Edit Table' : 'Add New Table'}</DialogTitle>
          <DialogDescription>
            {table
              ? 'Update the physical details and availability of this table.'
              : 'Register a new table in your restaurant system.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 py-4">
          <Field orientation="vertical">
            <FieldContent>
              <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                Table Name / Identifier
              </FieldTitle>
              <Input
                placeholder="e.g. Table 1 or Corner Table"
                {...register('name')}
                aria-invalid={!!errors.name}
              />
              <FieldError
                errors={[errors.name]}
                className="mt-1.5 text-[13px]"
              />
            </FieldContent>
          </Field>

          <div className="grid grid-cols-2 gap-4">
            <Field orientation="vertical">
              <FieldContent>
                <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                  Capacity (Persons)
                </FieldTitle>
                <Input
                  type="number"
                  {...register('capacity', { valueAsNumber: true })}
                  aria-invalid={!!errors.capacity}
                />
                <FieldError
                  errors={[errors.capacity]}
                  className="mt-1.5 text-[13px]"
                />
              </FieldContent>
            </Field>

            <Field orientation="vertical">
              <FieldContent>
                <FieldTitle className="text-foreground mb-1.5 flex justify-between text-[13px] font-semibold">
                  <span>Slug</span>
                  <span className="text-muted-foreground font-normal">
                    Optional
                  </span>
                </FieldTitle>
                <Input
                  placeholder="e.g. table-1"
                  {...register('slug')}
                  aria-invalid={!!errors.slug}
                />
                <FieldError
                  errors={[errors.slug]}
                  className="mt-1.5 text-[13px]"
                />
              </FieldContent>
            </Field>
          </div>

          <Field
            orientation="horizontal"
            className="border-border bg-muted/30 flex items-center justify-between rounded-lg border p-3"
          >
            <div className="space-y-0.5">
              <FieldTitle className="text-sm font-medium">
                Active Status
              </FieldTitle>
              <p className="text-muted-foreground text-[12px]">
                Enable or disable this table for bookings.
              </p>
            </div>
            <Switch
              checked={isActive}
              onCheckedChange={val => setValue('isActive', val)}
            />
          </Field>

          <DialogFooter>
            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full sm:w-auto"
            >
              {isSubmitting ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
