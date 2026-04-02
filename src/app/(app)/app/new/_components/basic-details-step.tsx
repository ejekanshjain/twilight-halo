'use client'

import { useRouter } from 'next/navigation'
import { useFormContext } from 'react-hook-form'
import { Button } from '~/components/ui/button'
import {
  Field,
  FieldContent,
  FieldError,
  FieldTitle
} from '~/components/ui/field'
import { Input } from '~/components/ui/input'
import type { UpsertRestaurantWithMenuForm } from '../../../actions/restaurants.validation'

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
    formState: { errors },
    trigger
  } = useFormContext<UpsertRestaurantWithMenuForm>()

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
      'numberOfTables'
    ])
    if (isStepValid) onNext()
  }

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      {/* Scrollable Form Content */}
      <div className="flex-1 overflow-y-auto scroll-smooth p-6 md:p-10">
        <div className="mx-auto max-w-5xl space-y-12">
          {/* Section 1: Basic Details */}
          <div className="flex flex-col gap-8 xl:flex-row xl:gap-16">
            {/* Section Header (Sticky on Desktop) */}
            <div className="shrink-0 xl:w-1/3">
              <div className="xl:sticky xl:top-0">
                <h2 className="text-lg font-bold text-gray-900">
                  Basic Details
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-gray-500">
                  General information and identity of your outlet. This
                  information will be displayed to your customers.
                </p>
              </div>
            </div>

            {/* Form Fields */}
            <div className="grid grid-cols-1 gap-x-6 gap-y-6 sm:grid-cols-2 xl:w-2/3">
              <Field orientation="vertical" data-invalid={!!errors.name}>
                <FieldContent>
                  <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                    Restaurant Name
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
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
                  <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                    URL Slug
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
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
                  <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                    Business Email
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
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
                  <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                    Phone Number
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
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

              <Field orientation="vertical" data-invalid={!!errors.numberOfTables}>
                <FieldContent>
                  <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                    Number of Tables
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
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

          <hr className="border-gray-100" />

          {/* Section 2: Location & Configuration */}
          <div className="flex flex-col gap-8 xl:flex-row xl:gap-16">
            {/* Section Header (Sticky on Desktop) */}
            <div className="shrink-0 xl:w-1/3">
              <div className="xl:sticky xl:top-0">
                <h2 className="text-lg font-bold text-gray-900">
                  Location & Billing
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-gray-500">
                  Set up your geographical location, currency, and tax
                  information for billing purposes.
                </p>
              </div>
            </div>

            {/* Form Fields */}
            <div className="grid grid-cols-1 gap-x-6 gap-y-6 sm:grid-cols-2 xl:w-2/3">
              <Field
                orientation="vertical"
                className="sm:col-span-2"
                data-invalid={!!errors.addressLine1}
              >
                <FieldContent>
                  <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                    Address Line 1
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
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
                  <FieldTitle className="mb-1.5 flex justify-between text-[13px] font-semibold text-gray-700">
                    <span>Address Line 2</span>
                    <span className="font-normal text-gray-400">Optional</span>
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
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
                  <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                    City
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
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
                  <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                    State / Province
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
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
                  <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                    Postal Code
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
                    placeholder="400001"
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
                  <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                    Country
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
                    placeholder="India"
                    {...register('country')}
                    aria-invalid={!!errors.country}
                  />
                  <FieldError
                    errors={[errors.country]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              {/* Logical divider inside the grid */}
              <div className="my-2 border-t border-dashed border-gray-200 sm:col-span-2" />

              <Field
                orientation="vertical"
                data-invalid={!!errors.currencyCode}
              >
                <FieldContent>
                  <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                    Currency
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
                    placeholder="INR"
                    {...register('currencyCode')}
                    aria-invalid={!!errors.currencyCode}
                  />
                  <FieldError
                    errors={[errors.currencyCode]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Field orientation="vertical" data-invalid={!!errors.timezone}>
                <FieldContent>
                  <FieldTitle className="mb-1.5 text-[13px] font-semibold text-gray-700">
                    Timezone
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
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

              {/* Tax Details */}
              <Field orientation="vertical" data-invalid={!!errors.gstin}>
                <FieldContent>
                  <FieldTitle className="mb-1.5 flex justify-between text-[13px] font-semibold text-gray-700">
                    <span>GSTIN</span>
                    <span className="font-normal text-gray-400">Optional</span>
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 uppercase transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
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
                  <FieldTitle className="mb-1.5 flex justify-between text-[13px] font-semibold text-gray-700">
                    <span>PAN</span>
                    <span className="font-normal text-gray-400">Optional</span>
                  </FieldTitle>
                  <Input
                    className="h-11 rounded-lg border-gray-300 bg-gray-50/50 uppercase transition-colors hover:bg-gray-50 focus:bg-white focus-visible:ring-1 focus-visible:ring-gray-900"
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
            </div>
          </div>
        </div>
      </div>

      {/* Persistent Bottom Action Bar */}
      <div className="-shrink-0 z-10 flex items-center justify-between gap-3 border-t border-gray-200 bg-gray-50/80 p-4 backdrop-blur-sm sm:justify-end sm:px-10">
        <Button
          variant="outline"
          type="button"
          className="h-11 w-full rounded-lg border-gray-300 bg-white px-6 text-sm font-semibold text-gray-700 transition-colors hover:bg-gray-50 hover:text-gray-900 sm:w-auto"
          onClick={() => router.back()}
        >
          Cancel
        </Button>
        {!isInitial ? (
          <Button
            type="submit"
            className="h-11 w-full rounded-lg bg-gray-900 px-8 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-gray-800 sm:w-auto"
          >
            Update Details
          </Button>
        ) : (
          <Button
            type="button"
            onClick={handleContinue}
            className="h-11 w-full rounded-lg bg-gray-900 px-8 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-gray-800 sm:w-auto"
          >
            Continue
          </Button>
        )}
      </div>
    </div>
  )
}
