'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useFieldArray, useForm, useWatch } from 'react-hook-form'
import { Button } from '~/components/ui/button'
import { Checkbox } from '~/components/ui/checkbox'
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
  FieldLabel,
  FieldTitle
} from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import { Textarea } from '~/components/ui/textarea'
import {
  toastErrorMessage,
  toastIfActionFailed,
  toastSuccessMessage
} from '~/lib/toast-message'
import { upsertTaxClassAction } from '../../../../actions/tax-classes'
import {
  upsertTaxClassSchema,
  type UpsertTaxClassForm
} from '../../../../actions/tax-classes.validation'

type TaxClassForEdit = {
  id: string
  name: string
  description: string | null
  isDefault: boolean
  includedInPrice: boolean
  isActive: boolean
  rates: Array<{
    id: string
    name: string
    rate: string
  }>
}

interface UpsertTaxClassDialogProps {
  restaurantId: string
  taxClass?: TaxClassForEdit
  children: React.ReactNode
}

function toFormDefaults(restaurantId: string, taxClass?: TaxClassForEdit) {
  return {
    id: taxClass?.id,
    restaurantId,
    name: taxClass?.name ?? '',
    description: taxClass?.description ?? '',
    isDefault: taxClass?.isDefault ?? false,
    includedInPrice: taxClass?.includedInPrice ?? false,
    isActive: taxClass?.isActive ?? true,
    rates: taxClass?.rates?.length
      ? taxClass.rates.map(r => ({
          name: r.name,
          rate: parseFloat(r.rate)
        }))
      : [
          {
            name: 'Tax',
            rate: 0
          }
        ]
  } satisfies UpsertTaxClassForm
}

export function UpsertTaxClassDialog({
  restaurantId,
  taxClass,
  children
}: UpsertTaxClassDialogProps) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
    setValue,
    control
  } = useForm<UpsertTaxClassForm>({
    resolver: zodResolver(upsertTaxClassSchema) as any,
    defaultValues: toFormDefaults(restaurantId, taxClass)
  })

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'rates'
  })

  const includedInPrice = useWatch({ control, name: 'includedInPrice' })
  const isDefault = useWatch({ control, name: 'isDefault' })
  const isActive = useWatch({ control, name: 'isActive' })

  // Seed the form once per open. Depend on taxClass?.id only
  // the record object is a fresh identity on every background refetch.
  useEffect(() => {
    if (!open) return

    reset(toFormDefaults(restaurantId, taxClass))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seed on open/id only
  }, [open, taxClass?.id, restaurantId, reset])

  async function onSubmit(values: UpsertTaxClassForm) {
    try {
      const result = await upsertTaxClassAction(values)

      if (toastIfActionFailed(result)) return

      toastSuccessMessage(
        taxClass
          ? 'Tax class updated successfully'
          : 'Tax class created successfully'
      )
      setOpen(false)
      queryClient.invalidateQueries({
        queryKey: [`tax-classes-${restaurantId}`]
      })
      queryClient.invalidateQueries({
        queryKey: [`tax-class-options-${restaurantId}`]
      })
    } catch {
      toastErrorMessage()
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-150">
        <DialogHeader className="border-border border-b px-6 pt-6 pb-4">
          <DialogTitle>
            {taxClass ? 'Edit Tax Class' : 'Add Tax Class'}
          </DialogTitle>
          <DialogDescription>
            {taxClass
              ? 'Update this tax class and its rates.'
              : 'Create a new tax class and define its rates.'}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <Field orientation="vertical">
                    <FieldContent>
                      <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                        Name
                      </FieldTitle>
                      <Input
                        placeholder="e.g. Standard rate"
                        {...register('name')}
                        aria-invalid={!!errors.name}
                      />
                      <FieldError
                        errors={[errors.name]}
                        className="mt-1.5 text-[13px]"
                      />
                    </FieldContent>
                  </Field>
                </div>

                <div className="sm:col-span-2">
                  <Field orientation="vertical">
                    <FieldContent>
                      <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                        Description (Optional)
                      </FieldTitle>
                      <Textarea
                        placeholder="Where should this class be used?"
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
                </div>

                <div className="grid grid-cols-1 gap-3 sm:col-span-2 sm:grid-cols-3">
                  <Field
                    orientation="horizontal"
                    className="items-center gap-2"
                  >
                    <Checkbox
                      checked={!!includedInPrice}
                      onCheckedChange={checked =>
                        setValue('includedInPrice', !!checked, {
                          shouldValidate: true
                        })
                      }
                    />
                    <FieldLabel className="text-sm font-normal">
                      Included in price
                    </FieldLabel>
                  </Field>
                  <Field
                    orientation="horizontal"
                    className="items-center gap-2"
                  >
                    <Checkbox
                      checked={!!isDefault}
                      onCheckedChange={checked => {
                        const next = !!checked
                        setValue('isDefault', next, { shouldValidate: true })
                        // The default has to be one the picker offers.
                        if (next) {
                          setValue('isActive', true, { shouldValidate: true })
                        }
                      }}
                    />
                    <FieldLabel className="text-sm font-normal">
                      Default class
                    </FieldLabel>
                  </Field>
                  <Field
                    orientation="horizontal"
                    className="items-center gap-2"
                  >
                    <Checkbox
                      checked={!!isActive}
                      onCheckedChange={checked => {
                        const next = !!checked
                        setValue('isActive', next, { shouldValidate: true })
                        if (!next) {
                          setValue('isDefault', false, { shouldValidate: true })
                        }
                      }}
                    />
                    <FieldLabel className="text-sm font-normal">
                      Active
                    </FieldLabel>
                  </Field>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">Tax rates</div>
                    <div className="text-muted-foreground text-xs">
                      Default rates are applied in calculations.
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() =>
                      append({
                        name: 'Tax',
                        rate: 0
                      })
                    }
                  >
                    <Plus className="mr-2 h-4 w-4" />
                    Add rate
                  </Button>
                </div>

                <FieldError errors={[errors.rates as any]} />

                <div className="space-y-2">
                  {fields.map((field, index) => {
                    const nameError = errors.rates?.[index]?.name
                    const rateError = errors.rates?.[index]?.rate

                    return (
                      <div
                        key={field.id}
                        className="border-border bg-card grid grid-cols-1 items-start gap-3 rounded-xl border p-4 sm:grid-cols-12"
                      >
                        <div className="sm:col-span-7">
                          <Field orientation="vertical">
                            <FieldContent>
                              <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                                Name
                              </FieldTitle>
                              <Input
                                placeholder="VAT / sales tax"
                                {...register(`rates.${index}.name` as const)}
                                aria-invalid={!!nameError}
                              />
                              <FieldError
                                errors={[nameError]}
                                className="mt-1.5 text-[13px]"
                              />
                            </FieldContent>
                          </Field>
                        </div>

                        <div className="sm:col-span-3">
                          <Field orientation="vertical">
                            <FieldContent>
                              <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                                Rate (%)
                              </FieldTitle>
                              <Input
                                type="number"
                                inputMode="decimal"
                                step="0.0001"
                                {...register(`rates.${index}.rate` as const, {
                                  valueAsNumber: true
                                })}
                                aria-invalid={!!rateError}
                              />
                              <FieldError
                                errors={[rateError]}
                                className="mt-1.5 text-[13px]"
                              />
                            </FieldContent>
                          </Field>
                        </div>

                        <div className="flex justify-end pt-6 sm:col-span-2 sm:pt-0">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            className="text-destructive"
                            onClick={() => remove(index)}
                            disabled={fields.length <= 1}
                          >
                            <Trash2 className="h-4 w-4" />
                            <span className="sr-only">Remove rate</span>
                          </Button>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          </div>

          <DialogFooter className="border-border bg-popover border-t px-6 py-4">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
