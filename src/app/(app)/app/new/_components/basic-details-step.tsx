'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { Controller, useFormContext, useWatch } from 'react-hook-form'
import { CountryPicker } from '~/components/country-picker'
import { TimezonePicker } from '~/components/timezone-picker'
import { Button } from '~/components/ui/button'
import {
  Field,
  FieldContent,
  FieldError,
  FieldTitle
} from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import { getCountry, isCountryCode } from '~/lib/country'
import { slugifyName } from '~/lib/validations'
import type { CreateRestaurantWithMenuForm } from '../../../actions/restaurants.validation'

export function BasicDetailsStep({
  isInitial,
  hasRestaurants = false,
  onNext
}: {
  isInitial: boolean
  hasRestaurants?: boolean
  onNext: () => void
}) {
  const router = useRouter()
  const {
    register,
    control,
    formState: { errors },
    getValues,
    setValue,
    trigger
  } = useFormContext<CreateRestaurantWithMenuForm>()
  const name = useWatch({ control, name: 'name' })
  const country = useWatch({ control, name: 'country' })
  const countryInfo = isCountryCode(country) ? getCountry(country) : null
  const slugRegister = register('slug')

  // Follow the name until the slug field is typed in. Skip validation while
  // the derived slug is empty so the form does not open with "Slug is required".
  const slugEdited = useRef(false)
  useEffect(() => {
    if (!isInitial || slugEdited.current) return
    const next = slugifyName(name ?? '')
    if (getValues('slug') === next) return
    setValue('slug', next, { shouldValidate: next.length > 0 })
  }, [name, isInitial, getValues, setValue])

  // Follow the country's default zone until you pick one in the timezone
  // picker. The initial country keeps the browser zone.
  const timezoneEdited = useRef(false)
  const previousCountry = useRef(country)
  useEffect(() => {
    if (previousCountry.current === country) return
    previousCountry.current = country
    if (!countryInfo || timezoneEdited.current) return
    setValue('timezone', countryInfo.defaultTimeZone, { shouldValidate: true })
  }, [country, countryInfo, setValue])

  const handleContinue = async () => {
    const isStepValid = await trigger([
      'name',
      'slug',
      'email',
      'phone',
      'addressLine1',
      'addressLine2',
      'city',
      'state',
      'postalCode',
      'country',
      'timezone',
      'gstin',
      'pan',
      'taxNumber',
      'numberOfTables'
    ])
    if (isStepValid) onNext()
  }

  return (
    <div className="space-y-5">
      <section className="border-border bg-card rounded-lg border shadow-sm">
        <div className="grid gap-6 p-5 lg:grid-cols-[260px_1fr] lg:p-6">
          <div>
            <h2 className="text-base font-semibold">Basic Details</h2>
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
              Name your restaurant and add the contact details guests will see.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field orientation="vertical" data-invalid={!!errors.name}>
              <FieldContent>
                <FieldTitle>Restaurant Name</FieldTitle>
                <Input
                  placeholder="e.g. Moonlight Diner"
                  {...register('name')}
                  aria-invalid={!!errors.name}
                />
                <FieldError errors={[errors.name]} />
              </FieldContent>
            </Field>

            <Field orientation="vertical" data-invalid={!!errors.slug}>
              <FieldContent>
                <FieldTitle>URL Slug</FieldTitle>
                <Input
                  placeholder="e.g. moonlight-diner"
                  {...slugRegister}
                  aria-invalid={!!errors.slug}
                  onChange={event => {
                    slugEdited.current = true
                    void slugRegister.onChange(event)
                  }}
                />
                <FieldError errors={[errors.slug]} />
              </FieldContent>
            </Field>

            <Field orientation="vertical" data-invalid={!!errors.email}>
              <FieldContent>
                <FieldTitle>Business Email</FieldTitle>
                <Input
                  type="email"
                  placeholder="hello@moonlight.com"
                  {...register('email')}
                  aria-invalid={!!errors.email}
                />
                <FieldError errors={[errors.email]} />
              </FieldContent>
            </Field>

            <Field orientation="vertical" data-invalid={!!errors.phone}>
              <FieldContent>
                <FieldTitle>Phone Number</FieldTitle>
                <Input
                  placeholder="+1 555 0100"
                  {...register('phone')}
                  aria-invalid={!!errors.phone}
                />
                <FieldError errors={[errors.phone]} />
              </FieldContent>
            </Field>

            <Field
              orientation="vertical"
              data-invalid={!!errors.numberOfTables}
            >
              <FieldContent>
                <FieldTitle>Number of Tables</FieldTitle>
                <Input
                  type="number"
                  placeholder="e.g. 10"
                  {...register('numberOfTables', { valueAsNumber: true })}
                  aria-invalid={!!errors.numberOfTables}
                />
                <FieldError errors={[errors.numberOfTables]} />
              </FieldContent>
            </Field>
          </div>
        </div>
      </section>

      <section className="border-border bg-card rounded-lg border shadow-sm">
        <div className="grid gap-6 p-5 lg:grid-cols-[260px_1fr] lg:p-6">
          <div>
            <h2 className="text-base font-semibold">Location & Billing</h2>
            <p className="text-muted-foreground mt-1 text-sm leading-relaxed">
              Set up your geographical location, currency, and tax information
              for billing purposes.
            </p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field
              orientation="vertical"
              className="sm:col-span-2"
              data-invalid={!!errors.addressLine1}
            >
              <FieldContent>
                <FieldTitle>Address Line 1</FieldTitle>
                <Input
                  placeholder="123 Street Name"
                  {...register('addressLine1')}
                  aria-invalid={!!errors.addressLine1}
                />
                <FieldError errors={[errors.addressLine1]} />
              </FieldContent>
            </Field>

            <Field
              orientation="vertical"
              className="sm:col-span-2"
              data-invalid={!!errors.addressLine2}
            >
              <FieldContent>
                <FieldTitle className="flex w-full justify-between">
                  <span>Address Line 2</span>
                  <span className="text-muted-foreground font-normal">
                    Optional
                  </span>
                </FieldTitle>
                <Input
                  placeholder="Apartment, suite, unit etc."
                  {...register('addressLine2')}
                  aria-invalid={!!errors.addressLine2}
                />
                <FieldError errors={[errors.addressLine2]} />
              </FieldContent>
            </Field>

            <Field orientation="vertical" data-invalid={!!errors.city}>
              <FieldContent>
                <FieldTitle>City</FieldTitle>
                <Input
                  placeholder="City"
                  {...register('city')}
                  aria-invalid={!!errors.city}
                />
                <FieldError errors={[errors.city]} />
              </FieldContent>
            </Field>

            <Field orientation="vertical" data-invalid={!!errors.state}>
              <FieldContent>
                <FieldTitle>State / Province</FieldTitle>
                <Input
                  placeholder="State or province"
                  {...register('state')}
                  aria-invalid={!!errors.state}
                />
                <FieldError errors={[errors.state]} />
              </FieldContent>
            </Field>

            {countryInfo?.postalCode ? (
              <Field orientation="vertical" data-invalid={!!errors.postalCode}>
                <FieldContent>
                  <FieldTitle>{countryInfo.postalCode.label}</FieldTitle>
                  <Input
                    placeholder={countryInfo.postalCode.example}
                    {...register('postalCode')}
                    aria-invalid={!!errors.postalCode}
                  />
                  <FieldError errors={[errors.postalCode]} />
                </FieldContent>
              </Field>
            ) : null}

            <Field orientation="vertical" data-invalid={!!errors.country}>
              <FieldContent>
                <FieldTitle>Country</FieldTitle>
                <Controller
                  control={control}
                  name="country"
                  render={({ field }) => (
                    <CountryPicker
                      value={field.value}
                      onChange={field.onChange}
                      invalid={!!errors.country}
                    />
                  )}
                />
                <FieldError errors={[errors.country]} />
              </FieldContent>
            </Field>

            <div className="border-border border-t border-dashed sm:col-span-2" />

            <Field orientation="vertical">
              <FieldContent>
                <FieldTitle>Currency</FieldTitle>
                <Input
                  value={countryInfo?.currencyCode ?? ''}
                  readOnly
                  disabled
                  aria-label="Currency, set by the country"
                />
                <p className="text-muted-foreground text-xs">
                  Follows the country and cannot change later.
                </p>
              </FieldContent>
            </Field>

            <Field orientation="vertical" data-invalid={!!errors.timezone}>
              <FieldContent>
                <FieldTitle>Timezone</FieldTitle>
                <Controller
                  control={control}
                  name="timezone"
                  render={({ field }) => (
                    <TimezonePicker
                      value={field.value}
                      onChange={value => {
                        timezoneEdited.current = true
                        field.onChange(value)
                      }}
                      invalid={!!errors.timezone}
                    />
                  )}
                />
                <FieldError errors={[errors.timezone]} />
              </FieldContent>
            </Field>

            {countryInfo?.taxIds.map(field => (
              <Field
                key={field.key}
                orientation="vertical"
                data-invalid={!!errors[field.key]}
              >
                <FieldContent>
                  <FieldTitle className="flex w-full justify-between">
                    <span>{field.label}</span>
                    {!field.required ? (
                      <span className="text-muted-foreground font-normal">
                        Optional
                      </span>
                    ) : null}
                  </FieldTitle>
                  <Input
                    className="uppercase"
                    placeholder={`e.g. ${field.example}`}
                    {...register(field.key)}
                    aria-invalid={!!errors[field.key]}
                  />
                  <FieldError errors={[errors[field.key]]} />
                </FieldContent>
              </Field>
            ))}

            <Field
              orientation="vertical"
              className="sm:col-span-2"
              data-invalid={!!errors.billingEmail}
            >
              <FieldContent>
                <FieldTitle className="flex w-full justify-between">
                  <span>Billing Email</span>
                  <span className="text-muted-foreground font-normal">
                    Optional
                  </span>
                </FieldTitle>
                <Input
                  type="email"
                  placeholder="billing@moonlight.com"
                  {...register('billingEmail')}
                  aria-invalid={!!errors.billingEmail}
                />
                <FieldError errors={[errors.billingEmail]} />
              </FieldContent>
            </Field>
          </div>
        </div>
      </section>

      <div className="bg-background/95 sticky bottom-0 flex justify-end gap-3 border-t py-4 backdrop-blur">
        <Button
          variant="outline"
          type="button"
          onClick={() => (hasRestaurants ? router.push('/app') : router.back())}
        >
          Cancel
        </Button>
        {!isInitial ? (
          <Button type="submit">Update details</Button>
        ) : (
          <Button type="button" onClick={handleContinue}>
            Continue
          </Button>
        )}
      </div>
    </div>
  )
}
