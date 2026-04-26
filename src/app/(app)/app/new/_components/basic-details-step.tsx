'use client'

import { useRouter } from 'next/navigation'
import { Controller, useFormContext, useWatch } from 'react-hook-form'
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
import type { UpsertRestaurantWithMenuForm } from '../../../actions/restaurants.validation'

const selectTriggerClass =
  'border-input bg-background hover:bg-accent/30 focus:bg-background focus-visible:ring-ring h-11 w-full rounded-lg transition-colors focus-visible:ring-1'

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
  } = useFormContext<UpsertRestaurantWithMenuForm>()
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
    <div className="border-border bg-card flex h-full flex-col overflow-hidden rounded-2xl border shadow-sm">
      <div className="flex-1 overflow-y-auto scroll-smooth p-6 md:p-10">
        <div className="mx-auto max-w-5xl space-y-12">
          <div className="flex flex-col gap-8 xl:flex-row xl:gap-16">
            <div className="shrink-0 xl:w-1/3">
              <div className="xl:sticky xl:top-0">
                <h2 className="text-foreground text-lg font-bold">
                  Basic Details
                </h2>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                  General information and identity of your outlet. This
                  information will be displayed to your customers.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-x-6 gap-y-6 sm:grid-cols-2 xl:w-2/3">
              <Field orientation="vertical" data-invalid={!!errors.name}>
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    Restaurant Name
                  </FieldTitle>
                  <Input
                    className="border-input bg-background hover:bg-accent/30 focus:bg-background focus-visible:ring-ring h-11 rounded-lg transition-colors focus-visible:ring-1"
                    placeholder="e.g. Moonlight Diner"
                    {...register('name')}
                    aria-invalid={!!errors.name}
                  />
                  <FieldError
                    errors={[errors.name]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Field orientation="vertical" data-invalid={!!errors.slug}>
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    URL Slug
                  </FieldTitle>
                  <Input
                    className="border-input bg-background hover:bg-accent/30 focus:bg-background focus-visible:ring-ring h-11 rounded-lg transition-colors focus-visible:ring-1"
                    placeholder="e.g. moonlight-diner"
                    {...register('slug')}
                    aria-invalid={!!errors.slug}
                  />
                  <FieldError
                    errors={[errors.slug]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Field orientation="vertical" data-invalid={!!errors.email}>
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    Business Email
                  </FieldTitle>
                  <Input
                    className="border-input bg-background hover:bg-accent/30 focus:bg-background focus-visible:ring-ring h-11 rounded-lg transition-colors focus-visible:ring-1"
                    type="email"
                    placeholder="hello@moonlight.com"
                    {...register('email')}
                    aria-invalid={!!errors.email}
                  />
                  <FieldError
                    errors={[errors.email]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Field orientation="vertical" data-invalid={!!errors.phone}>
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    Phone Number
                  </FieldTitle>
                  <Input
                    className="border-input bg-background hover:bg-accent/30 focus:bg-background focus-visible:ring-ring h-11 rounded-lg transition-colors focus-visible:ring-1"
                    placeholder="+91 9999999999"
                    {...register('phone')}
                    aria-invalid={!!errors.phone}
                  />
                  <FieldError
                    errors={[errors.phone]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Field
                orientation="vertical"
                data-invalid={!!errors.numberOfTables}
              >
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    Number of Tables
                  </FieldTitle>
                  <Input
                    className="border-input bg-background hover:bg-accent/30 focus:bg-background focus-visible:ring-ring h-11 rounded-lg transition-colors focus-visible:ring-1"
                    type="number"
                    placeholder="e.g. 10"
                    {...register('numberOfTables', { valueAsNumber: true })}
                    aria-invalid={!!errors.numberOfTables}
                  />
                  <FieldError
                    errors={[errors.numberOfTables]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>
            </div>
          </div>

          <hr className="border-border" />

          <div className="flex flex-col gap-8 xl:flex-row xl:gap-16">
            <div className="shrink-0 xl:w-1/3">
              <div className="xl:sticky xl:top-0">
                <h2 className="text-foreground text-lg font-bold">
                  Location & Billing
                </h2>
                <p className="text-muted-foreground mt-2 text-sm leading-relaxed">
                  Set up your geographical location, currency, and tax
                  information for billing purposes.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-x-6 gap-y-6 sm:grid-cols-2 xl:w-2/3">
              <Field
                orientation="vertical"
                className="sm:col-span-2"
                data-invalid={!!errors.addressLine1}
              >
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    Address Line 1
                  </FieldTitle>
                  <Input
                    className="border-input bg-background hover:bg-accent/30 focus:bg-background focus-visible:ring-ring h-11 rounded-lg transition-colors focus-visible:ring-1"
                    placeholder="123 Street Name"
                    {...register('addressLine1')}
                    aria-invalid={!!errors.addressLine1}
                  />
                  <FieldError
                    errors={[errors.addressLine1]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Field
                orientation="vertical"
                className="sm:col-span-2"
                data-invalid={!!errors.addressLine2}
              >
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 flex justify-between text-[13px] font-semibold">
                    <span>Address Line 2</span>
                    <span className="text-muted-foreground font-normal">
                      Optional
                    </span>
                  </FieldTitle>
                  <Input
                    className="border-input bg-background hover:bg-accent/30 focus:bg-background focus-visible:ring-ring h-11 rounded-lg transition-colors focus-visible:ring-1"
                    placeholder="Apartment, suite, unit etc."
                    {...register('addressLine2')}
                    aria-invalid={!!errors.addressLine2}
                  />
                  <FieldError
                    errors={[errors.addressLine2]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Field orientation="vertical" data-invalid={!!errors.city}>
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    City
                  </FieldTitle>
                  <Input
                    className="border-input bg-background hover:bg-accent/30 focus:bg-background focus-visible:ring-ring h-11 rounded-lg transition-colors focus-visible:ring-1"
                    placeholder="Mumbai"
                    {...register('city')}
                    aria-invalid={!!errors.city}
                  />
                  <FieldError
                    errors={[errors.city]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Field orientation="vertical" data-invalid={!!errors.state}>
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    State / Province
                  </FieldTitle>
                  <Input
                    className="border-input bg-background hover:bg-accent/30 focus:bg-background focus-visible:ring-ring h-11 rounded-lg transition-colors focus-visible:ring-1"
                    placeholder="Maharashtra"
                    {...register('state')}
                    aria-invalid={!!errors.state}
                  />
                  <FieldError
                    errors={[errors.state]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Field orientation="vertical" data-invalid={!!errors.postalCode}>
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    Postal Code
                  </FieldTitle>
                  <Input
                    className="border-input bg-background hover:bg-accent/30 focus:bg-background focus-visible:ring-ring h-11 rounded-lg transition-colors focus-visible:ring-1"
                    placeholder={country === 'USA' ? '10001' : '400001'}
                    {...register('postalCode')}
                    aria-invalid={!!errors.postalCode}
                  />
                  <FieldError
                    errors={[errors.postalCode]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Field orientation="vertical" data-invalid={!!errors.country}>
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    Country
                  </FieldTitle>
                  <Controller
                    control={control}
                    name="country"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger
                          className={selectTriggerClass}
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
                  <FieldError
                    errors={[errors.country]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <div className="border-border my-2 border-t border-dashed sm:col-span-2" />

              <Field
                orientation="vertical"
                data-invalid={!!errors.currencyCode}
              >
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    Currency
                  </FieldTitle>
                  <Controller
                    control={control}
                    name="currencyCode"
                    render={({ field }) => (
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <SelectTrigger
                          className={selectTriggerClass}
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
                  <FieldError
                    errors={[errors.currencyCode]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Field orientation="vertical" data-invalid={!!errors.timezone}>
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    Timezone
                  </FieldTitle>
                  <Input
                    className="border-input bg-background hover:bg-accent/30 focus:bg-background focus-visible:ring-ring h-11 rounded-lg transition-colors focus-visible:ring-1"
                    placeholder="Asia/Kolkata"
                    {...register('timezone')}
                    aria-invalid={!!errors.timezone}
                  />
                  <FieldError
                    errors={[errors.timezone]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              {country === 'India' ? (
                <>
                  <Field orientation="vertical" data-invalid={!!errors.gstin}>
                    <FieldContent>
                      <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                        GSTIN
                      </FieldTitle>
                      <Input
                        className="border-input bg-background hover:bg-accent/30 focus:bg-background focus-visible:ring-ring h-11 rounded-lg uppercase transition-colors focus-visible:ring-1"
                        placeholder="e.g. 22AAAAA0000A1Z5"
                        {...register('gstin')}
                        aria-invalid={!!errors.gstin}
                      />
                      <FieldError
                        errors={[errors.gstin]}
                        className="mt-1.5 text-[13px]"
                      />
                    </FieldContent>
                  </Field>

                  <Field orientation="vertical" data-invalid={!!errors.pan}>
                    <FieldContent>
                      <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                        PAN
                      </FieldTitle>
                      <Input
                        className="border-input bg-background hover:bg-accent/30 focus:bg-background focus-visible:ring-ring h-11 rounded-lg uppercase transition-colors focus-visible:ring-1"
                        placeholder="e.g. ABCDE1234F"
                        {...register('pan')}
                        aria-invalid={!!errors.pan}
                      />
                      <FieldError
                        errors={[errors.pan]}
                        className="mt-1.5 text-[13px]"
                      />
                    </FieldContent>
                  </Field>
                </>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <div className="-shrink-0 border-border bg-muted/60 z-10 flex items-center justify-between gap-3 border-t p-4 backdrop-blur-sm sm:justify-end sm:px-10">
        <Button
          variant="outline"
          type="button"
          className="h-11 w-full rounded-lg px-6 text-sm font-semibold sm:w-auto"
          onClick={() => router.back()}
        >
          Cancel
        </Button>
        {!isInitial ? (
          <Button
            type="submit"
            className="h-11 w-full rounded-lg px-8 text-sm font-semibold sm:w-auto"
          >
            Update Details
          </Button>
        ) : (
          <Button
            type="button"
            onClick={handleContinue}
            className="h-11 w-full rounded-lg px-8 text-sm font-semibold sm:w-auto"
          >
            Continue
          </Button>
        )}
      </div>
    </div>
  )
}
