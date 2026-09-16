'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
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
  FieldDescription,
  FieldError,
  FieldLabel
} from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput
} from '~/components/ui/input-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '~/components/ui/select'
import { Switch } from '~/components/ui/switch'
import { Textarea } from '~/components/ui/textarea'
import {
  CHARGE_APPLIES,
  CHARGE_APPLY_LABELS,
  CHARGE_TYPE_LABELS,
  CHARGE_TYPES,
  defaultChargeApply,
  type ChargeApply,
  type ChargeType
} from '~/lib/charges-domain'
import { getCurrency } from '~/lib/currency'
import { money } from '~/lib/money'
import { useSafeActionQuery } from '~/lib/safe-action-client'
import { toastIfActionFailed, toastSuccessMessage } from '~/lib/toast-message'
import { upsertChargeAction } from '../../../../actions/charges'
import {
  upsertChargeSchema,
  type UpsertChargeForm
} from '../../../../actions/charges.validation'
import { getTaxClassOptionsAction } from '../../../../actions/tax-classes'

/** Select value for "no tax class"; an empty string is not a valid item. */
const NO_TAX_CLASS = 'none'

export type ChargeForEdit = {
  id: string
  name: string
  description: string | null
  type: ChargeType
  value: string
  apply: ChargeApply
  taxClassId: string | null
  autoApplyQr: boolean
  autoApplyStaff: boolean
  isActive: boolean
  sortOrder: number
}

function toFormDefaults(
  restaurantId: string,
  charge?: ChargeForEdit
): UpsertChargeForm {
  return {
    id: charge?.id,
    restaurantId,
    name: charge?.name ?? '',
    description: charge?.description ?? '',
    type: charge?.type ?? 'percentage',
    // Stored with four decimals; show what the owner typed.
    value: charge ? money(charge.value).toString() : '',
    apply: charge?.apply ?? 'before_tax',
    taxClassId: charge?.taxClassId ?? '',
    autoApplyQr: charge?.autoApplyQr ?? false,
    autoApplyStaff: charge?.autoApplyStaff ?? false,
    isActive: charge?.isActive ?? true,
    sortOrder: charge?.sortOrder ?? 0
  }
}

/**
 * Add or edit a charge. Wraps its trigger, so the list's button and each row's
 * menu item both open it.
 */
export function UpsertChargeDialog({
  restaurantId,
  currencyCode,
  charge,
  children
}: {
  restaurantId: string
  currencyCode: string
  charge?: ChargeForEdit
  children: React.ReactNode
}) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, dirtyFields },
    reset,
    setValue,
    control
  } = useForm<UpsertChargeForm>({
    resolver: zodResolver(upsertChargeSchema),
    defaultValues: toFormDefaults(restaurantId, charge)
  })

  const type = useWatch({ control, name: 'type' })

  const { data: taxClasses } = useSafeActionQuery(
    `tax-class-options-${restaurantId}`,
    getTaxClassOptionsAction,
    restaurantId,
    { enabled: open }
  )

  // Seed the form once per open. Depend on charge?.id only: the record object
  // is a fresh identity on every background refetch, and re-seeding on it would
  // discard what the owner has typed.
  useEffect(() => {
    if (!open) return
    reset(toFormDefaults(restaurantId, charge))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- seed on open/id only
  }, [open, charge?.id, restaurantId, reset])

  // A new charge on a menu priced with tax included starts on items after
  // tax. The tax classes can arrive after the dialog opens, so apply it once
  // per open, and never over a choice the owner already made.
  const appliedDefaultRef = useRef(false)
  useEffect(() => {
    if (!open) {
      appliedDefaultRef.current = false
      return
    }
    if (charge || !taxClasses || appliedDefaultRef.current) return
    appliedDefaultRef.current = true
    if (dirtyFields.apply) return
    setValue('apply', defaultChargeApply(taxClasses))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per open; the ref guards refetches
  }, [open, charge?.id, taxClasses, setValue])

  async function onSubmit(values: UpsertChargeForm) {
    const result = await upsertChargeAction(values)
    if (toastIfActionFailed(result)) return

    toastSuccessMessage(charge ? 'Charge updated' : 'Charge added')
    setOpen(false)
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: [`charges-${restaurantId}`] }),
      // The pickers where staff place and edit orders read this list.
      queryClient.invalidateQueries({
        queryKey: [`orderable-charges-${restaurantId}`]
      })
    ])
  }

  // A class that is inactive can stay on this charge but is not offered to
  // anything else.
  const classOptions = (taxClasses ?? []).filter(
    option => option.isActive || option.id === charge?.taxClassId
  )

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-140">
        <DialogHeader className="border-border border-b px-6 pt-6 pb-4">
          <DialogTitle>{charge ? 'Edit Charge' : 'Add Charge'}</DialogTitle>
          <DialogDescription>
            {charge
              ? 'Changes apply to new orders. Orders already placed keep the charge as it was when they were placed.'
              : 'Add a service charge or fee that orders pay on top of their items.'}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
            <Field>
              <FieldLabel htmlFor="charge-name">Name</FieldLabel>
              <Input
                id="charge-name"
                placeholder="e.g. Service charge"
                {...register('name')}
                aria-invalid={!!errors.name}
              />
              <FieldDescription>
                Guests see this name on their order and invoice.
              </FieldDescription>
              <FieldError errors={[errors.name]} />
            </Field>

            <Field>
              <FieldLabel htmlFor="charge-description">
                Description (optional)
              </FieldLabel>
              <Textarea
                id="charge-description"
                className="resize-none"
                placeholder="For staff: when this charge applies"
                {...register('description')}
                aria-invalid={!!errors.description}
              />
              <FieldError errors={[errors.description]} />
            </Field>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="charge-type">Type</FieldLabel>
                <Controller
                  control={control}
                  name="type"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="charge-type" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CHARGE_TYPES.map(value => (
                          <SelectItem key={value} value={value}>
                            {CHARGE_TYPE_LABELS[value]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="charge-value">
                  {type === 'percentage' ? 'Percentage' : 'Amount'}
                </FieldLabel>
                <InputGroup>
                  {type === 'flat' && (
                    <InputGroupAddon>
                      {getCurrency(currencyCode).code}
                    </InputGroupAddon>
                  )}
                  <InputGroupInput
                    id="charge-value"
                    inputMode="decimal"
                    placeholder={type === 'flat' ? '20' : '10'}
                    {...register('value')}
                    aria-invalid={!!errors.value}
                  />
                  {type === 'percentage' && (
                    <InputGroupAddon align="inline-end">%</InputGroupAddon>
                  )}
                </InputGroup>
                <FieldError errors={[errors.value]} />
              </Field>
            </div>

            {type === 'percentage' && (
              <Field>
                <FieldLabel htmlFor="charge-apply">Calculate on</FieldLabel>
                <Controller
                  control={control}
                  name="apply"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger id="charge-apply" className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {CHARGE_APPLIES.map(value => (
                          <SelectItem key={value} value={value}>
                            {CHARGE_APPLY_LABELS[value]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                />
                <FieldDescription>
                  Use items after tax when your menu prices already include tax.
                </FieldDescription>
              </Field>
            )}

            <Field>
              <FieldLabel htmlFor="charge-tax-class">Tax class</FieldLabel>
              <Controller
                control={control}
                name="taxClassId"
                render={({ field }) => (
                  <Select
                    value={field.value || NO_TAX_CLASS}
                    onValueChange={value =>
                      field.onChange(value === NO_TAX_CLASS ? '' : value)
                    }
                  >
                    <SelectTrigger id="charge-tax-class" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NO_TAX_CLASS}>No tax</SelectItem>
                      {classOptions.map(option => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              <FieldError errors={[errors.taxClassId]} />
            </Field>

            <div className="space-y-3">
              <SwitchRow
                control={control}
                name="autoApplyQr"
                label="Apply to guest orders"
                description="Added to every order placed from the QR menu. Guests see it before they order."
              />
              <SwitchRow
                control={control}
                name="autoApplyStaff"
                label="Apply to staff orders"
                description="Ticked by default when staff place an order. Staff can untick it."
              />
              <SwitchRow
                control={control}
                name="isActive"
                label="Active"
                description="Past orders keep an inactive charge, but staff cannot add it to new ones."
              />
            </div>

            <Field className="sm:max-w-40">
              <FieldLabel htmlFor="charge-sort-order">Sort order</FieldLabel>
              <Input
                id="charge-sort-order"
                type="number"
                step="1"
                {...register('sortOrder', {
                  // An emptied field means the default order, not NaN.
                  setValueAs: value => (value === '' ? 0 : Number(value))
                })}
                aria-invalid={!!errors.sortOrder}
              />
              <FieldError errors={[errors.sortOrder]} />
            </Field>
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

function SwitchRow({
  control,
  name,
  label,
  description
}: {
  control: ReturnType<typeof useForm<UpsertChargeForm>>['control']
  name: 'autoApplyQr' | 'autoApplyStaff' | 'isActive'
  label: string
  description: string
}) {
  const id = `charge-${name}`
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field orientation="horizontal">
          <FieldContent>
            <FieldLabel htmlFor={id}>{label}</FieldLabel>
            <FieldDescription>{description}</FieldDescription>
          </FieldContent>
          <Switch
            id={id}
            checked={!!field.value}
            onCheckedChange={field.onChange}
          />
        </Field>
      )}
    />
  )
}
