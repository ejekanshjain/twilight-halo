'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import {
  AlertTriangle,
  BadgeCheck,
  Loader2,
  MapPin,
  Save,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2
} from 'lucide-react'
import { useAction } from 'next-safe-action/hooks'
import { useRouter } from 'next/navigation'
import type { ComponentType, ReactNode } from 'react'
import { useState } from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import {
  deleteRestaurantAction,
  updateRestaurantSettingsAction
} from '~/app/(app)/actions/restaurants'
import {
  updateRestaurantSettingsSchema,
  type UpdateRestaurantSettingsForm
} from '~/app/(app)/actions/restaurants.validation'
import { TimezonePicker } from '~/components/timezone-picker'
import { Badge } from '~/components/ui/badge'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '~/components/ui/select'
import { Switch } from '~/components/ui/switch'
import { OWNERSHIP_DEMOTION_NOTICE } from '~/lib/rbac'
import {
  toastActionError,
  toastErrorMessage,
  toastSuccessMessage
} from '~/lib/toast-message'
import { FileUpload } from '../../../../../../components/file-upload'
import { TransferOwnershipDialog } from './transfer-ownership-dialog'

type RestaurantSettings = UpdateRestaurantSettingsForm & {
  ownerId: string
  role: string
  isOwner: boolean
  id: string
}

type PlanCapabilities = {
  name: string
  enableOrdering: boolean
  enablePayments: boolean
} | null

const inputClass =
  'h-11 rounded-lg bg-background transition-colors hover:bg-accent/30 focus-visible:ring-1'
const selectTriggerClass =
  'h-11 w-full rounded-lg bg-background transition-colors hover:bg-accent/30 focus-visible:ring-1'

function Section({
  icon: Icon,
  title,
  description,
  children
}: {
  icon: ComponentType<{ className?: string }>
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <section className="border-border bg-card rounded-lg border shadow-sm">
      <div className="grid gap-6 p-5 lg:grid-cols-[260px_1fr] lg:p-6">
        <div className="flex gap-3">
          <div className="bg-primary/10 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold">{title}</h2>
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
              {description}
            </p>
          </div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">{children}</div>
      </div>
    </section>
  )
}

function TextField({
  label,
  optional,
  error,
  className,
  ...props
}: React.ComponentProps<typeof Input> & {
  label: string
  optional?: boolean
  error?: { message?: string }
}) {
  return (
    <Field orientation="vertical" data-invalid={!!error} className={className}>
      <FieldContent>
        <FieldTitle className="mb-1.5 flex w-full justify-between text-[13px] font-semibold">
          <span>{label}</span>
          {optional ? (
            <span className="text-muted-foreground font-normal">Optional</span>
          ) : null}
        </FieldTitle>
        <Input className={inputClass} aria-invalid={!!error} {...props} />
        <FieldError errors={[error]} className="text-[13px]" />
      </FieldContent>
    </Field>
  )
}

function SelectField({
  label,
  error,
  value,
  placeholder,
  options,
  onValueChange
}: {
  label: string
  error?: { message?: string }
  value: string
  placeholder: string
  options: { label: string; value: string }[]
  onValueChange: (value: string) => void
}) {
  return (
    <Field orientation="vertical" data-invalid={!!error}>
      <FieldContent>
        <FieldTitle className="mb-1.5 text-[13px] font-semibold">
          {label}
        </FieldTitle>
        <Select value={value} onValueChange={onValueChange}>
          <SelectTrigger className={selectTriggerClass} aria-invalid={!!error}>
            <SelectValue placeholder={placeholder} />
          </SelectTrigger>
          <SelectContent>
            {options.map(option => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError errors={[error]} className="text-[13px]" />
      </FieldContent>
    </Field>
  )
}

export function RestaurantSettingsForm({
  restaurant,
  plan,
  logoCurrentUrl
}: {
  restaurant: RestaurantSettings
  plan: PlanCapabilities
  logoCurrentUrl?: string | null
}) {
  const router = useRouter()
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deleteConfirmation, setDeleteConfirmation] = useState('')
  const canEnableOrdering = !!plan?.enableOrdering
  const canEnablePayment = !!plan?.enablePayments

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors }
  } = useForm<UpdateRestaurantSettingsForm>({
    resolver: zodResolver(updateRestaurantSettingsSchema),
    defaultValues: {
      id: restaurant.id,
      name: restaurant.name,
      slug: restaurant.slug,
      phone: restaurant.phone,
      email: restaurant.email,
      addressLine1: restaurant.addressLine1,
      addressLine2: restaurant.addressLine2,
      city: restaurant.city,
      state: restaurant.state,
      postalCode: restaurant.postalCode,
      country: restaurant.country,
      currencyCode: restaurant.currencyCode,
      timezone: restaurant.timezone,
      gstin: restaurant.gstin,
      pan: restaurant.pan,
      logoUrl: restaurant.logoUrl,
      enableOrdering: canEnableOrdering && restaurant.enableOrdering,
      enablePayment: canEnablePayment && restaurant.enablePayment,
      confirmSlugChange: false
    }
  })

  const country = useWatch({ control, name: 'country' })
  const watchedSlug = useWatch({ control, name: 'slug' })
  const confirmSlugChange = useWatch({ control, name: 'confirmSlugChange' })
  const slugChanged =
    (watchedSlug ?? '').trim().toLowerCase() !== restaurant.slug

  const { execute: executeDelete, isExecuting: isDeleting } = useAction(
    deleteRestaurantAction,
    {
      onSuccess: () => {
        toastSuccessMessage('Restaurant deleted')
        router.push('/app')
      },
      onError: ({ error }) => {
        toastActionError(error, 'Failed to delete restaurant')
        setDeleteDialogOpen(false)
      }
    }
  )

  const { execute, isExecuting } = useAction(updateRestaurantSettingsAction, {
    onSuccess: () => {
      toastSuccessMessage('Restaurant settings updated')
      router.refresh()
    },
    onError: ({ error }) => {
      toastActionError(error, 'Failed to update restaurant settings')
    }
  })

  function handleDeleteDialogChange(open: boolean) {
    if (!open) setDeleteConfirmation('')
    setDeleteDialogOpen(open)
  }

  const canDelete = deleteConfirmation === 'DELETE' && !isDeleting

  const onSubmit = (data: UpdateRestaurantSettingsForm) => {
    if (data.slug !== restaurant.slug && !data.confirmSlugChange) {
      toastErrorMessage(
        'Changing the URL slug invalidates every printed QR code. Confirm the change below before saving.'
      )
      return
    }

    execute({
      ...data,
      enableOrdering: canEnableOrdering && data.enableOrdering,
      enablePayment: canEnablePayment && data.enablePayment,
      confirmSlugChange:
        data.slug !== restaurant.slug ? !!data.confirmSlugChange : undefined
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
      <Section
        icon={Store}
        title="Identity"
        description="The name, public menu link, and logo shown to guests."
      >
        <TextField
          label="Restaurant Name"
          placeholder="Moonlight Diner"
          error={errors.name}
          {...register('name')}
        />
        <TextField
          label="URL Slug"
          placeholder="moonlight-diner"
          error={errors.slug}
          {...register('slug', {
            onChange: () => {
              if (confirmSlugChange) setValue('confirmSlugChange', false)
            }
          })}
        />
        {slugChanged ? (
          <div className="border-destructive/30 bg-destructive/5 space-y-3 rounded-lg border p-4 sm:col-span-2">
            <div className="flex items-start gap-2">
              <AlertTriangle className="text-destructive mt-0.5 size-4 shrink-0" />
              <div className="space-y-1">
                <p className="text-sm font-medium">
                  Changing the slug breaks printed QR codes
                </p>
                <p className="text-muted-foreground text-sm">
                  Table QR codes point at{' '}
                  <code className="text-foreground">
                    /m/{restaurant.slug}/…
                  </code>
                  . After you save, those links stop working until you reprint
                  every code with the new slug.
                </p>
              </div>
            </div>
            <label className="flex items-start gap-2 text-sm">
              <Checkbox
                checked={!!confirmSlugChange}
                onCheckedChange={checked =>
                  setValue('confirmSlugChange', checked === true, {
                    shouldValidate: true
                  })
                }
                className="mt-0.5"
              />
              <span>
                I understand existing QR codes will stop working and I will
                reprint them
              </span>
            </label>
          </div>
        ) : null}
        <Field orientation="vertical" data-invalid={!!errors.logoUrl}>
          <FieldContent>
            <FieldTitle className="mb-1.5 flex w-full justify-between text-[13px] font-semibold">
              <span>Logo</span>
              <span className="text-muted-foreground font-normal">
                Optional
              </span>
            </FieldTitle>
            <FileUpload
              accept="image/*"
              restaurantId={restaurant.id}
              currentUrl={logoCurrentUrl}
              onClientUploadFinish={key => setValue('logoUrl', key ?? '')}
              className="w-32"
              sizes="128px"
            />
            <FieldError errors={[errors.logoUrl]} className="text-[13px]" />
          </FieldContent>
        </Field>
      </Section>

      <Section
        icon={BadgeCheck}
        title="Contact"
        description="Business contact details for receipts and customer reference."
      >
        <TextField
          label="Business Email"
          type="email"
          placeholder="hello@moonlight.com"
          error={errors.email}
          {...register('email')}
        />
        <TextField
          label="Phone Number"
          placeholder="+91 9999999999"
          error={errors.phone}
          {...register('phone')}
        />
      </Section>

      <Section
        icon={MapPin}
        title="Location"
        description="Address, currency, and timezone used across operations."
      >
        <TextField
          label="Address Line 1"
          placeholder="123 Street Name"
          error={errors.addressLine1}
          className="sm:col-span-2"
          {...register('addressLine1')}
        />
        <TextField
          label="Address Line 2"
          optional
          placeholder="Apartment, suite, unit etc."
          error={errors.addressLine2}
          className="sm:col-span-2"
          {...register('addressLine2')}
        />
        <TextField
          label="City"
          placeholder="Mumbai"
          error={errors.city}
          {...register('city')}
        />
        <TextField
          label="State / Province"
          optional
          placeholder="Maharashtra"
          error={errors.state}
          {...register('state')}
        />
        <TextField
          label="Postal Code"
          placeholder={country === 'USA' ? '10001' : '400001'}
          error={errors.postalCode}
          {...register('postalCode')}
        />
        <Controller
          control={control}
          name="country"
          render={({ field }) => (
            <SelectField
              label="Country"
              placeholder="Select country"
              value={field.value}
              onValueChange={field.onChange}
              error={errors.country}
              options={[
                { label: 'India', value: 'India' },
                { label: 'USA', value: 'USA' }
              ]}
            />
          )}
        />
        <Controller
          control={control}
          name="currencyCode"
          render={({ field }) => (
            <SelectField
              label="Currency"
              placeholder="Select currency"
              value={field.value}
              onValueChange={field.onChange}
              error={errors.currencyCode}
              options={[
                { label: 'INR', value: 'INR' },
                { label: 'USD', value: 'USD' }
              ]}
            />
          )}
        />
        <Controller
          control={control}
          name="timezone"
          render={({ field }) => (
            <Field orientation="vertical" data-invalid={!!errors.timezone}>
              <FieldContent>
                <FieldTitle className="mb-1.5 text-[13px] font-semibold">
                  Timezone
                </FieldTitle>
                <TimezonePicker
                  value={field.value}
                  onChange={field.onChange}
                  invalid={!!errors.timezone}
                />
                <FieldError errors={[errors.timezone]} />
              </FieldContent>
            </Field>
          )}
        />
      </Section>

      {country === 'India' ? (
        <Section
          icon={BadgeCheck}
          title="Tax"
          description="Required Indian tax identifiers for invoices and reports."
        >
          <TextField
            label="GSTIN"
            placeholder="22AAAAA0000A1Z5"
            error={errors.gstin}
            className="uppercase"
            {...register('gstin')}
          />
          <TextField
            label="PAN"
            placeholder="ABCDE1234F"
            error={errors.pan}
            className="uppercase"
            {...register('pan')}
          />
        </Section>
      ) : null}

      <Section
        icon={ShoppingBag}
        title="Features"
        description={`Controlled by ${plan?.name || 'your active'} plan.`}
      >
        <Controller
          control={control}
          name="enableOrdering"
          render={({ field }) => (
            <Field
              orientation="horizontal"
              data-disabled={!canEnableOrdering}
              className="border-border rounded-lg border p-4"
            >
              <Switch
                checked={field.value}
                disabled={!canEnableOrdering}
                onCheckedChange={field.onChange}
                aria-label="Enable ordering"
              />
              <FieldContent>
                <div className="flex items-center gap-2">
                  <FieldTitle>Online Ordering</FieldTitle>
                  {!canEnableOrdering ? (
                    <Badge variant="secondary">Plan locked</Badge>
                  ) : null}
                </div>
                <FieldDescription>
                  Accept customer carts from the public table menu.
                </FieldDescription>
              </FieldContent>
            </Field>
          )}
        />
        <Controller
          control={control}
          name="enablePayment"
          render={({ field }) => (
            <Field
              orientation="horizontal"
              data-disabled={!canEnablePayment}
              className="border-border rounded-lg border p-4"
            >
              <Switch
                checked={field.value}
                disabled={!canEnablePayment}
                onCheckedChange={field.onChange}
                aria-label="Enable payment"
              />
              <FieldContent>
                <div className="flex items-center gap-2">
                  <FieldTitle>Payments</FieldTitle>
                  {!canEnablePayment ? (
                    <Badge variant="secondary">Plan locked</Badge>
                  ) : null}
                </div>
                <FieldDescription>
                  Let guests pay online when a payment gateway is active.
                </FieldDescription>
              </FieldContent>
            </Field>
          )}
        />
      </Section>

      {restaurant.isOwner ? (
        <section className="border-border bg-card rounded-lg border shadow-sm">
          <div className="grid gap-6 p-5 lg:grid-cols-[260px_1fr] lg:p-6">
            <div className="flex gap-3">
              <div className="bg-primary/10 text-primary flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
                <ShieldCheck className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold">Ownership</h2>
                <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                  You are the owner of this restaurant. Transfer ownership to
                  hand over full control to another member.
                </p>
              </div>
            </div>
            <div className="flex items-start">
              <div className="border-border w-full rounded-lg border p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium">Transfer ownership</p>
                    <p className="text-muted-foreground mt-1 text-sm">
                      {OWNERSHIP_DEMOTION_NOTICE}
                    </p>
                  </div>
                  <TransferOwnershipDialog
                    restaurantId={restaurant.id}
                    restaurantName={restaurant.name}
                  >
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="shrink-0"
                    >
                      <ShieldCheck className="mr-1.5 h-3.5 w-3.5" />
                      Transfer
                    </Button>
                  </TransferOwnershipDialog>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {restaurant.isOwner ? (
        <section className="border-destructive/30 bg-card rounded-lg border shadow-sm">
          <div className="grid gap-6 p-5 lg:grid-cols-[260px_1fr] lg:p-6">
            <div className="flex gap-3">
              <div className="text-destructive flex h-9 w-9 shrink-0 items-center justify-center rounded-lg">
                <Trash2 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold">Danger Zone</h2>
                <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
                  Permanent actions that cannot be undone.
                </p>
              </div>
            </div>
            <div className="flex items-start">
              <div className="border-border w-full rounded-lg border p-4">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-sm font-medium">
                      Delete this restaurant
                    </p>
                    <p className="text-muted-foreground mt-1 text-sm">
                      Permanently remove this restaurant and all its data. This
                      cannot be undone.
                    </p>
                  </div>
                  <Dialog
                    open={deleteDialogOpen}
                    onOpenChange={handleDeleteDialogChange}
                  >
                    <DialogTrigger asChild>
                      <Button
                        type="button"
                        variant="destructive"
                        size="sm"
                        className="shrink-0"
                      >
                        <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                        Delete
                      </Button>
                    </DialogTrigger>
                    <DialogContent>
                      <DialogHeader>
                        <DialogTitle>Delete Restaurant?</DialogTitle>
                        <DialogDescription>
                          This will permanently delete{' '}
                          <strong>{restaurant.name}</strong> and all associated
                          data: menu items, tables, orders, and settings. This
                          action cannot be undone.
                        </DialogDescription>
                      </DialogHeader>
                      <Field orientation="vertical">
                        <FieldContent>
                          <FieldTitle className="text-[13px] font-semibold">
                            Type DELETE to confirm
                          </FieldTitle>
                          <Input
                            value={deleteConfirmation}
                            onChange={e =>
                              setDeleteConfirmation(e.target.value)
                            }
                            placeholder="DELETE"
                            autoComplete="off"
                            className="mt-1.5"
                          />
                          <FieldDescription className="mt-1.5">
                            Deletion is permanent. Type DELETE exactly.
                          </FieldDescription>
                        </FieldContent>
                      </Field>
                      <DialogFooter>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => handleDeleteDialogChange(false)}
                          disabled={isDeleting}
                        >
                          Cancel
                        </Button>
                        <Button
                          type="button"
                          variant="destructive"
                          disabled={!canDelete}
                          onClick={() =>
                            executeDelete({
                              restaurantId: restaurant.id,
                              confirmation: 'DELETE'
                            })
                          }
                        >
                          {isDeleting ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          ) : null}
                          Yes, delete restaurant
                        </Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : null}

      <div className="bg-background/95 sticky bottom-0 flex justify-end border-t py-4 backdrop-blur">
        <Button type="submit" disabled={isExecuting} className="h-10">
          {isExecuting ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Save className="mr-2 h-4 w-4" />
          )}
          Save Settings
        </Button>
      </div>
    </form>
  )
}
