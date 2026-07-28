'use client'

import { useRouter } from 'next/navigation'
import { Controller, useFormContext, useWatch } from 'react-hook-form'
import { TimezonePicker } from '~/components/timezone-picker'
import { Button } from '~/components/ui/button'
import {
  Field,
  FieldContent,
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
import type { CreateRestaurantWithMenuForm } from '../../../actions/restaurants.validation'

export function BasicDetailsStep({
  isInitial,
  onNext
}: {
  isInitial: boolean
  onNext: () => void
}) {
  const router = useRouter()
  const {
    register,
    control,
    formState: { errors },
    trigger
  } = useFormContext<CreateRestaurantWithMenuForm>()
  const country = useWatch({ control, name: 'country' })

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
      'currencyCode',
      'timezone',
      'gstin',
      'pan',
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
                  {...register('slug')}
                  aria-invalid={!!errors.slug}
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
                  placeholder="+91 9999999999"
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
                  placeholder="Mumbai"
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
                  placeholder="Maharashtra"
                  {...register('state')}
                  aria-invalid={!!errors.state}
                />
                <FieldError errors={[errors.state]} />
              </FieldContent>
            </Field>

            <Field orientation="vertical" data-invalid={!!errors.postalCode}>
              <FieldContent>
                <FieldTitle>Postal Code</FieldTitle>
                <Input
                  placeholder={country === 'USA' ? '10001' : '400001'}
                  {...register('postalCode')}
                  aria-invalid={!!errors.postalCode}
                />
                <FieldError errors={[errors.postalCode]} />
              </FieldContent>
            </Field>

            <Field orientation="vertical" data-invalid={!!errors.country}>
              <FieldContent>
                <FieldTitle>Country</FieldTitle>
                <Controller
                  control={control}
                  name="country"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        className="w-full"
                        aria-invalid={!!errors.country}
                      >
                        <SelectValue placeholder="Select country" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="India">India</SelectItem>
                        <SelectItem value="USA">USA</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
                <FieldError errors={[errors.country]} />
              </FieldContent>
            </Field>

            <div className="border-border border-t border-dashed sm:col-span-2" />

            <Field orientation="vertical" data-invalid={!!errors.currencyCode}>
              <FieldContent>
                <FieldTitle>Currency</FieldTitle>
                <Controller
                  control={control}
                  name="currencyCode"
                  render={({ field }) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger
                        className="w-full"
                        aria-invalid={!!errors.currencyCode}
                      >
                        <SelectValue placeholder="Select currency" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="INR">INR</SelectItem>
                        <SelectItem value="USD">USD</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                />
                <FieldError errors={[errors.currencyCode]} />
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
                      onChange={field.onChange}
                      invalid={!!errors.timezone}
                    />
                  )}
                />
                <FieldError errors={[errors.timezone]} />
              </FieldContent>
            </Field>

            {country === 'India' ? (
              <>
                <Field orientation="vertical" data-invalid={!!errors.gstin}>
                  <FieldContent>
                    <FieldTitle>GSTIN</FieldTitle>
                    <Input
                      className="uppercase"
                      placeholder="e.g. 22AAAAA0000A1Z5"
                      {...register('gstin')}
                      aria-invalid={!!errors.gstin}
                    />
                    <FieldError errors={[errors.gstin]} />
                  </FieldContent>
                </Field>

                <Field orientation="vertical" data-invalid={!!errors.pan}>
                  <FieldContent>
                    <FieldTitle>PAN</FieldTitle>
                    <Input
                      className="uppercase"
                      placeholder="e.g. ABCDE1234F"
                      {...register('pan')}
                      aria-invalid={!!errors.pan}
                    />
                    <FieldError errors={[errors.pan]} />
                  </FieldContent>
                </Field>
              </>
            ) : null}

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
        <Button variant="outline" type="button" onClick={() => router.back()}>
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
