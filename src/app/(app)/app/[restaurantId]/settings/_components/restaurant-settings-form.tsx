'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import {
  AlertTriangle,
  BadgeCheck,
  Calculator,
  Loader2,
  MapPin,
  Save,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  UserRound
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
import { getCountry, isCountryCode } from '~/lib/country'
import {
  GUEST_FIELD_MODE_LABELS,
  GUEST_FIELD_MODES,
  type GuestFieldMode
} from '~/lib/guest-details'
import { OWNERSHIP_DEMOTION_NOTICE } from '~/lib/rbac'
import {
  toastActionError,
  toastErrorMessage,
  toastSuccessMessage
} from '~/lib/toast-message'
import { FileUpload } from '../../../../../../components/file-upload'
import { DemoDataSection } from './demo-data-section'
import { TransferOwnershipDialog } from './transfer-ownership-dialog'

type RestaurantSettings = UpdateRestaurantSettingsForm & {
  ownerId: string
  role: string
  isOwner: boolean
  id: string
  country: string
  currencyCode: string
}

type PlanCapabilities = {
  name: string
  enableOrdering: boolean
  enablePayments: boolean
} | null

const GUEST_FIELDS = [
  { name: 'guestPhoneMode', other: 'guestEmailMode', label: 'Phone number' },
  { name: 'guestEmailMode', other: 'guestPhoneMode', label: 'Email' }
] as const

const inputClass =
  'h-11 rounded-lg bg-background transition-colors hover:bg-accent/30 focus-visible:ring-1'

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
  description,
  ...props
}: React.ComponentProps<typeof Input> & {
  label: string
  optional?: boolean
  error?: { message?: string }
  description?: string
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
        {description ? (
          <FieldDescription className="mt-1.5 text-[12px]">
            {description}
          </FieldDescription>
        ) : null}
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
  const queryClient = useQueryClient()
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
      billingEmail: restaurant.billingEmail,
      addressLine1: restaurant.addressLine1,
      addressLine2: restaurant.addressLine2,
      city: restaurant.city,
      state: restaurant.state,
      postalCode: restaurant.postalCode,
      timezone: restaurant.timezone,
      gstin: restaurant.gstin,
      pan: restaurant.pan,
      taxNumber: restaurant.taxNumber,
      taxRounding: restaurant.taxRounding,
      roundingMode: restaurant.roundingMode,
      logoUrl: restaurant.logoUrl,
      enableOrdering: canEnableOrdering && restaurant.enableOrdering,
      enablePayment: canEnablePayment && restaurant.enablePayment,
      guestPhoneMode: restaurant.guestPhoneMode,
      guestEmailMode: restaurant.guestEmailMode,
      confirmSlugChange: false
    }
  })

  const country = restaurant.country
  const countryInfo = isCountryCode(country) ? getCountry(country) : null
  const watchedSlug = useWatch({ control, name: 'slug' })
  const confirmSlugChange = useWatch({ control, name: 'confirmSlugChange' })
  const slugChanged =
    (watchedSlug ?? '').trim().toLowerCase() !== restaurant.slug
  const guestModes = {
    guestPhoneMode: useWatch({ control, name: 'guestPhoneMode' }),
    guestEmailMode: useWatch({ control, name: 'guestEmailMode' })
  }

  const { execute: executeDelete, isExecuting: isDeleting } = useAction(
    deleteRestaurantAction,
    {
      onSuccess: () => {
        toastSuccessMessage('Restaurant deleted')
        void queryClient.invalidateQueries({ queryKey: ['user-restaurants'] })
        router.push('/app')
        router.refresh()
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
        description="Business contact details for receipts and customer reference. Billing messages go to the billing email when it is set."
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
          placeholder="+1 555 0100"
          error={errors.phone}
          {...register('phone')}
        />
        <TextField
          label="Billing Email"
          optional
          type="email"
          placeholder="billing@moonlight.com"
          error={errors.billingEmail}
          description="Leave empty to use the business email."
          {...register('billingEmail')}
        />
      </Section>

      <Section
        icon={MapPin}
        title="Location"
        description="Address and timezone used across operations. Country and currency are set when you create the restaurant."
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
          placeholder="City"
          error={errors.city}
          {...register('city')}
        />
        <TextField
          label="State / Province"
          optional
          placeholder="State or province"
          error={errors.state}
          {...register('state')}
        />
        {countryInfo?.postalCode ? (
          <TextField
            label={countryInfo.postalCode.label}
            placeholder={countryInfo.postalCode.example}
            error={errors.postalCode}
            {...register('postalCode')}
          />
        ) : null}
        <TextField
          label="Country"
          value={countryInfo?.name ?? restaurant.country}
          disabled
          readOnly
          description="Fixed at restaurant creation. Changing it would rewrite tax rules and invoice identity."
        />
        <TextField
          label="Currency"
          value={restaurant.currencyCode}
          disabled
          readOnly
          description="Fixed at restaurant creation so historical orders and invoices keep their amounts."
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

      {countryInfo?.taxIds.length ? (
        <Section
          icon={BadgeCheck}
          title="Tax Identifiers"
          description={`Tax registration details printed on invoices for restaurants in ${countryInfo.name}.`}
        >
          {countryInfo.taxIds.map(field => (
            <TextField
              key={field.key}
              label={field.label}
              optional={!field.required}
              placeholder={field.example}
              error={errors[field.key]}
              className="uppercase"
              {...register(field.key)}
            />
          ))}
        </Section>
      ) : null}

      <Section
        icon={Calculator}
        title="Tax Rounding"
        description={`How tax amounts are rounded on orders and invoices. The defaults follow ${countryInfo?.name ?? 'your country'}; change them only if your accountant asks for it.`}
      >
        <Controller
          control={control}
          name="taxRounding"
          render={({ field }) => (
            <Field orientation="vertical" data-invalid={!!errors.taxRounding}>
              <FieldContent>
                <FieldTitle className="mb-1.5 text-[13px] font-semibold">
                  Rounding policy
                </FieldTitle>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger className={inputClass}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="line">Per line</SelectItem>
                    <SelectItem value="invoice">
                      Once per rate per invoice
                    </SelectItem>
                  </SelectContent>
                </Select>
                <FieldDescription className="mt-1.5 text-[12px]">
                  Per line rounds each item&apos;s tax and adds them up. Once
                  per rate rounds the invoice total for each rate, which Japan
                  requires and US and UK tills use.
                </FieldDescription>
                <FieldError
                  errors={[errors.taxRounding]}
                  className="text-[13px]"
                />
              </FieldContent>
            </Field>
          )}
        />
        <Controller
          control={control}
          name="roundingMode"
          render={({ field }) => (
            <Field orientation="vertical" data-invalid={!!errors.roundingMode}>
              <FieldContent>
                <FieldTitle className="mb-1.5 text-[13px] font-semibold">
                  Rounding mode
                </FieldTitle>
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger className={inputClass}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="half_up">Half up</SelectItem>
                    <SelectItem value="down">Down</SelectItem>
                    <SelectItem value="up">Up</SelectItem>
                  </SelectContent>
                </Select>
                <FieldDescription className="mt-1.5 text-[12px]">
                  Applies to each tax amount and discount. Sums are never
                  rounded.
                </FieldDescription>
                <FieldError
                  errors={[errors.roundingMode]}
                  className="text-[13px]"
                />
              </FieldContent>
            </Field>
          )}
        />
      </Section>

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

      <Section
        icon={UserRound}
        title="Guest Details"
        description="What the checkout asks for when guests order from the table menu. Keep phone or email required, so your team can reach every guest."
      >
        {GUEST_FIELDS.map(guestField => (
          <Controller
            key={guestField.name}
            control={control}
            name={guestField.name}
            render={({ field }) => (
              <Field
                orientation="vertical"
                data-invalid={!!errors[guestField.name]}
              >
                <FieldContent>
                  <FieldTitle className="mb-1.5 text-[13px] font-semibold">
                    {guestField.label}
                  </FieldTitle>
                  <Select
                    value={field.value}
                    onValueChange={value =>
                      field.onChange(value as GuestFieldMode)
                    }
                  >
                    <SelectTrigger className={inputClass}>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {GUEST_FIELD_MODES.map(mode => (
                        <SelectItem
                          key={mode}
                          value={mode}
                          // Only one field can stop being required at a time.
                          disabled={
                            mode !== 'required' &&
                            guestModes[guestField.other] !== 'required'
                          }
                        >
                          {GUEST_FIELD_MODE_LABELS[mode]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError
                    errors={[errors[guestField.name]]}
                    className="text-[13px]"
                  />
                </FieldContent>
              </Field>
            )}
          />
        ))}
      </Section>

      {restaurant.isOwner ? (
        <DemoDataSection restaurantId={restaurant.id} />
      ) : null}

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
