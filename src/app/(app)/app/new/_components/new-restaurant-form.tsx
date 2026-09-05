'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useAction } from 'next-safe-action/hooks'
import { useEffect, useRef, useState, useTransition } from 'react'
import { FormProvider, useForm, useWatch } from 'react-hook-form'
import { browserTimeZone } from '~/components/timezone-picker'
import { Badge } from '~/components/ui/badge'
import {
  toastActionError,
  toastErrorMessage,
  toastSuccessMessage
} from '~/lib/toast-message'

import { createRestaurantAction } from '../../../actions/restaurants'
import {
  createRestaurantWithMenuSchema,
  type CreateRestaurantWithMenuForm
} from '../../../actions/restaurants.validation'

import { getItemsFromImages } from '../../../actions/menu'
import { BasicDetailsStep } from './basic-details-step'
import { MenuImportStep } from './menu-import-step'
import { ReviewItemsStep } from './review-items-step'

export function NewRestaurantForm({
  initialData,
  defaultEmail,
  defaultPhone,
  onSuccess
}: {
  initialData?: CreateRestaurantWithMenuForm
  defaultEmail?: string
  defaultPhone?: string
  onSuccess?: () => void
}) {
  const [step, setStep] = useState<1 | 2 | 3>(1)

  const [images, setImages] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])
  const previewsRef = useRef<string[]>([])
  const [isExtracting, startExtracting] = useTransition()

  const form = useForm<any>({
    resolver: zodResolver(createRestaurantWithMenuSchema),
    mode: 'onChange',
    reValidateMode: 'onChange',
    defaultValues: (initialData || {
      name: '',
      slug: '',
      phone: defaultPhone || '',
      email: defaultEmail || '',
      addressLine1: '',
      addressLine2: '',
      city: '',
      state: '',
      postalCode: '',
      country: 'IN',
      timezone: browserTimeZone(),
      gstin: '',
      pan: '',
      taxNumber: '',
      billingEmail: '',
      menuItems: [],
      numberOfTables: 10
    }) as any
  })

  // Revoke blob URLs only on unmount. Create/revoke on add/remove lives in the
  // file handlers so we don't sync previews from images via an Effect.
  useEffect(() => {
    return () => {
      previewsRef.current.forEach(url => URL.revokeObjectURL(url))
    }
  }, [])

  const name = useWatch({ control: form.control, name: 'name' })
  useEffect(() => {
    if (name && !initialData && !form.getValues('slug')) {
      const suggestedSlug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/(^-|-$)/g, '')
      form.setValue('slug', suggestedSlug, { shouldValidate: true })
    }
  }, [name, initialData, form])

  const { execute: upsert, isExecuting: isSaving } = useAction(
    createRestaurantAction,
    {
      onSuccess: ({ data }) => {
        toastSuccessMessage(
          initialData ? 'Restaurant updated' : 'Restaurant created with menu!'
        )
        if (onSuccess) onSuccess()
        if (!initialData && data?.id) {
          // eslint-disable-next-line @next/next/no-location-assign-relative-destination
          window.location.href = `/app/${data.id}/dashboard`
        }
      },
      onError: ({ error }) => {
        toastActionError(error, 'Failed to save restaurant')
      }
    }
  )

  const handleFileChange = (
    e:
      | React.ChangeEvent<HTMLInputElement>
      | { target: { files: FileList | File[] } }
  ) => {
    const files = Array.from(e.target.files || [])
    const urls = files.map(file => URL.createObjectURL(file))
    setImages(prev => [...prev, ...files])
    setPreviews(prev => {
      const next = [...prev, ...urls]
      previewsRef.current = next
      return next
    })
  }

  const handleRemoveImage = (idx: number) => {
    setPreviews(prev => {
      const url = prev[idx]
      if (url) URL.revokeObjectURL(url)
      const next = prev.filter((_, i) => i !== idx)
      previewsRef.current = next
      return next
    })
    setImages(prev => prev.filter((_, i) => i !== idx))
  }

  const handleExtract = () => {
    if (images.length === 0) {
      toastErrorMessage('Please upload at least one image.')
      return
    }
    startExtracting(async () => {
      try {
        const formData = new FormData()
        formData.append('country', form.getValues('country'))
        images.forEach(img => formData.append('images', img))
        const data = await getItemsFromImages(formData)
        if (data && data.length > 0) {
          form.setValue('menuItems', data)
          setStep(3)
          toastSuccessMessage(`Successfully extracted ${data.length} items!`)
        } else {
          toastErrorMessage('No items could be extracted.')
        }
      } catch (err) {
        toastActionError(err, 'Failed to extract items')
      }
    })
  }

  const handleFinalSubmit = (data: CreateRestaurantWithMenuForm) => {
    upsert(data)
  }

  return (
    <div className="space-y-6">
      {!initialData && (
        <div className="mb-6 flex flex-wrap items-center gap-2">
          <Badge variant={step === 1 ? 'default' : 'outline'}>1. Details</Badge>
          <Badge variant={step === 2 ? 'default' : 'outline'}>
            2. Import Menu
          </Badge>
          <Badge variant={step === 3 ? 'default' : 'outline'}>
            3. Review Items
          </Badge>
        </div>
      )}

      <FormProvider {...form}>
        <form
          onSubmit={form.handleSubmit(handleFinalSubmit, errors => {
            console.error('Onboarding Validation Errors:', errors)
            const errorCount = Object.keys(errors).length
            if (errorCount > 0) {
              toastErrorMessage(
                `Please fix ${errorCount} error${errorCount > 1 ? 's' : ''} in the form before submitting.`
              )
            }
          })}
          className="space-y-8"
        >
          {step === 1 && (
            <BasicDetailsStep
              isInitial={!initialData}
              onNext={() => setStep(2)}
            />
          )}

          {step === 2 && (
            <MenuImportStep
              images={images}
              previews={previews}
              isExtracting={isExtracting}
              onFileChange={handleFileChange}
              removeImage={handleRemoveImage}
              onExtract={handleExtract}
              onBack={() => setStep(1)}
              onSkip={() => setStep(3)}
            />
          )}

          {step === 3 && (
            <ReviewItemsStep isSaving={isSaving} onBack={() => setStep(2)} />
          )}
        </form>
      </FormProvider>
    </div>
  )
}
