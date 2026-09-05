'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form'
import { upsertAddOnGroupAction } from '~/app/(app)/actions/add-ons'
import {
  upsertAddOnGroupSchema,
  type UpsertAddOnGroupForm
} from '~/app/(app)/actions/add-ons.validation'
import { useRestaurantContext } from '~/app/(app)/app/_components/restaurant-context'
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
  FieldDescription,
  FieldError,
  FieldTitle
} from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import { Label } from '~/components/ui/label'
import { Switch } from '~/components/ui/switch'
import { MAX_ADD_ONS_PER_GROUP } from '~/lib/constants'
import { currencyDigits, moneyInputStep } from '~/lib/currency'
import { moneyString } from '~/lib/money'
import { toastIfActionFailed, toastSuccessMessage } from '~/lib/toast-message'

export type AddOnGroupRecord = {
  id: string
  name: string
  isRequired: boolean
  minSelections: number
  maxSelections: number | null
  sortOrder: number
  addOns: {
    id: string
    name: string
    price: string
    isAvailable: boolean
  }[]
}

const fieldTitleClass = 'text-foreground mb-1.5 text-[13px] font-semibold'

function toFormDefaults(
  restaurantId: string,
  menuItemId: string,
  digits: number,
  nextSortOrder: number,
  group?: AddOnGroupRecord
): UpsertAddOnGroupForm {
  return {
    id: group?.id,
    restaurantId,
    menuItemId,
    name: group?.name ?? '',
    isRequired: group?.isRequired ?? false,
    minSelections: group?.minSelections ?? 0,
    maxSelections: group?.maxSelections ?? null,
    sortOrder: group?.sortOrder ?? nextSortOrder,
    addOns: group?.addOns.length
      ? group.addOns.map(addOn => ({
          id: addOn.id,
          name: addOn.name,
          price: moneyString(addOn.price, digits),
          isAvailable: addOn.isAvailable
        }))
      : [{ name: '', price: moneyString(0, digits), isAvailable: true }]
  }
}

/** Empty number inputs mean "no value"; keep them out of the number parser. */
const optionalInt = (value: unknown) =>
  value === '' || value === null || value === undefined ? null : Number(value)

export function UpsertAddOnGroupDialog({
  restaurantId,
  menuItemId,
  group,
  nextSortOrder,
  onSaved,
  children
}: {
  restaurantId: string
  menuItemId: string
  group?: AddOnGroupRecord
  nextSortOrder: number
  onSaved: () => void
  children: React.ReactNode
}) {
  const { currencyCode } = useRestaurantContext()
  const digits = currencyDigits(currencyCode)
  const [open, setOpen] = useState(false)

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting }
  } = useForm<UpsertAddOnGroupForm>({
    resolver: zodResolver(upsertAddOnGroupSchema) as any,
    defaultValues: toFormDefaults(
      restaurantId,
      menuItemId,
      digits,
      nextSortOrder,
      group
    )
  })

  const { fields, append, remove } = useFieldArray({ control, name: 'addOns' })
  const isRequired = useWatch({ control, name: 'isRequired' })

  // Seed once per open. `group` is a fresh identity on every background
  // refetch, so depending on it would wipe what the user is typing.
  useEffect(() => {
    if (!open) return
    reset(
      toFormDefaults(restaurantId, menuItemId, digits, nextSortOrder, group)
    )
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seed on open and id only
  }, [open, group?.id, reset])

  async function onSubmit(values: UpsertAddOnGroupForm) {
    const result = await upsertAddOnGroupAction(values)
    if (toastIfActionFailed(result)) return
    toastSuccessMessage(group ? 'Add-on group updated' : 'Add-on group added')
    setOpen(false)
    onSaved()
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl">
        <DialogHeader className="border-border shrink-0 border-b px-6 pt-6 pb-4">
          <DialogTitle>
            {group ? 'Edit Add-on Group' : 'Add Add-on Group'}
          </DialogTitle>
          <DialogDescription>
            A group is one question for the guest, such as “Which size?”. Its
            options are the answers they can pick.
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-6 py-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field orientation="vertical" className="sm:col-span-2">
                <FieldContent>
                  <FieldTitle className={fieldTitleClass}>
                    Group Name
                  </FieldTitle>
                  <Input
                    placeholder="e.g. Size, Toppings, Spice level"
                    {...register('name')}
                    aria-invalid={!!errors.name}
                  />
                  <FieldError
                    errors={[errors.name]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Controller
                control={control}
                name="isRequired"
                render={({ field }) => (
                  <Field
                    orientation="horizontal"
                    className="border-border flex items-center justify-between rounded-lg border p-3 sm:col-span-2"
                  >
                    <div className="space-y-0.5">
                      <FieldTitle className="text-sm font-medium">
                        Required
                      </FieldTitle>
                      <p className="text-muted-foreground text-[12px]">
                        Guests must pick at least one option before adding the
                        item.
                      </p>
                    </div>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                      aria-label="Required"
                    />
                  </Field>
                )}
              />

              <Field orientation="vertical">
                <FieldContent>
                  <FieldTitle className={fieldTitleClass}>
                    Minimum Selections
                  </FieldTitle>
                  <Input
                    type="number"
                    min={0}
                    {...register('minSelections', {
                      setValueAs: value => optionalInt(value) ?? 0
                    })}
                    aria-invalid={!!errors.minSelections}
                  />
                  <FieldDescription className="mt-1.5 text-[12px]">
                    {isRequired
                      ? 'Use 1 or more for a required group.'
                      : '0 lets guests skip this group.'}
                  </FieldDescription>
                  <FieldError
                    errors={[errors.minSelections]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Field orientation="vertical">
                <FieldContent>
                  <FieldTitle className="mb-1.5 flex w-full justify-between text-[13px] font-semibold">
                    <span>Maximum Selections</span>
                    <span className="text-muted-foreground font-normal">
                      Optional
                    </span>
                  </FieldTitle>
                  <Input
                    type="number"
                    min={1}
                    placeholder="No limit"
                    {...register('maxSelections', { setValueAs: optionalInt })}
                    aria-invalid={!!errors.maxSelections}
                  />
                  <FieldDescription className="mt-1.5 text-[12px]">
                    Set 1 for a single choice such as size.
                  </FieldDescription>
                  <FieldError
                    errors={[errors.maxSelections]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Field orientation="vertical">
                <FieldContent>
                  <FieldTitle className={fieldTitleClass}>
                    Sort Order
                  </FieldTitle>
                  <Input
                    type="number"
                    {...register('sortOrder', {
                      setValueAs: value => optionalInt(value) ?? 0
                    })}
                    aria-invalid={!!errors.sortOrder}
                  />
                  <FieldDescription className="mt-1.5 text-[12px]">
                    Lower numbers appear first on the guest menu.
                  </FieldDescription>
                  <FieldError
                    errors={[errors.sortOrder]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>
            </div>

            <div className="space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold">Options</p>
                  <p className="text-muted-foreground text-xs">
                    The price is added on top of the item price. Use 0 for a
                    free option.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={fields.length >= MAX_ADD_ONS_PER_GROUP}
                  onClick={() =>
                    append({
                      name: '',
                      price: moneyString(0, digits),
                      isAvailable: true
                    })
                  }
                >
                  <Plus className="mr-2 size-4" />
                  Add option
                </Button>
              </div>

              <FieldError errors={[errors.addOns as any]} />

              <div className="space-y-2">
                {fields.map((field, index) => {
                  const nameError = errors.addOns?.[index]?.name
                  const priceError = errors.addOns?.[index]?.price

                  return (
                    <div
                      key={field.id}
                      className="border-border bg-card grid grid-cols-1 items-start gap-3 rounded-xl border p-4 sm:grid-cols-12"
                    >
                      <div className="sm:col-span-6">
                        <Field orientation="vertical">
                          <FieldContent>
                            <FieldTitle className={fieldTitleClass}>
                              Name
                            </FieldTitle>
                            <Input
                              placeholder="e.g. Large"
                              {...register(`addOns.${index}.name` as const)}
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
                            <FieldTitle className={fieldTitleClass}>
                              Price ({currencyCode})
                            </FieldTitle>
                            <Input
                              type="number"
                              inputMode="decimal"
                              min={0}
                              step={moneyInputStep(currencyCode)}
                              {...register(`addOns.${index}.price` as const)}
                              aria-invalid={!!priceError}
                            />
                            <FieldError
                              errors={[priceError]}
                              className="mt-1.5 text-[13px]"
                            />
                          </FieldContent>
                        </Field>
                      </div>

                      <div className="flex items-center gap-2 pt-1 sm:col-span-2 sm:pt-7">
                        <Controller
                          control={control}
                          name={`addOns.${index}.isAvailable` as const}
                          render={({ field: available }) => (
                            <>
                              <Checkbox
                                id={`add-on-available-${field.id}`}
                                checked={available.value}
                                onCheckedChange={checked =>
                                  available.onChange(checked === true)
                                }
                              />
                              <Label
                                htmlFor={`add-on-available-${field.id}`}
                                className="cursor-pointer text-sm"
                              >
                                Available
                              </Label>
                            </>
                          )}
                        />
                      </div>

                      <div className="flex justify-end sm:col-span-1 sm:pt-6">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          className="text-destructive"
                          onClick={() => remove(index)}
                          disabled={fields.length <= 1}
                          aria-label={`Remove option ${index + 1}`}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>

          <DialogFooter className="border-border bg-popover shrink-0 border-t px-6 py-4">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
