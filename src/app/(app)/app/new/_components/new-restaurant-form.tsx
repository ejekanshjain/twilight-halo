'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useAction } from 'next-safe-action/hooks'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { FormProvider, useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { Badge } from '~/components/ui/badge'

import { upsertRestaurantAction } from '../../../actions/restaurants'
import {
  upsertRestaurantWithMenuSchema,
  type UpsertRestaurantWithMenuForm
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
  initialData?: UpsertRestaurantWithMenuForm
  defaultEmail?: string
  defaultPhone?: string
  onSuccess?: () => void
}) {
  const router = useRouter()
  const [step, setStep] = useState<1 | 2 | 3>(1)

  const [images, setImages] = useState<File[]>([])
  const [previews, setPreviews] = useState<string[]>([])
  const [isExtracting, startExtracting] = useTransition()

  const form = useForm<any>({
    resolver: zodResolver(upsertRestaurantWithMenuSchema),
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
      country: 'India',
      currencyCode: 'INR',
      timezone:
        Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata',
      gstin: '',
      pan: '',
      menuItems: [],
      numberOfTables: 10
    }) as any
  })

  useEffect(() => {
    if (images.length === 0) {
      setPreviews([])
      return
    }
    const nextPreviews = images.map(file => URL.createObjectURL(file))
    setPreviews(nextPreviews)
    return () => nextPreviews.forEach(url => URL.revokeObjectURL(url))
  }, [images])

  const name = form.watch('name')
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
      upsertRestaurantAction,
      {
        onSuccess: ({ data }) => {
          toast.success(
              initialData ? 'Restaurant updated' : 'Restaurant created with menu!'
          )
          if (onSuccess) onSuccess()
          if (!initialData && data?.id) {
            router.push(`/app/${data.id}/dashboard`)
          }
        },
        onError: ({ error }) => {
          toast.error(error.serverError || 'Failed to save restaurant')
        }
      }
  )

  const handleFileChange = (
      e:
          | React.ChangeEvent<HTMLInputElement>
          | { target: { files: FileList | File[] } }
  ) => {
    const files = Array.from(e.target.files || [])
    setImages(prev => [...prev, ...files])
  }

  const handleRemoveImage = (idx: number) => {
    setImages(prev => prev.filter((_, i) => i !== idx))
  }

  const handleExtract = () => {
    if (images.length === 0) {
      toast.error('Please upload at least one image.')
      return
    }
    startExtracting(async () => {
      try {
        const formData = new FormData()
        images.forEach(img => formData.append('images', img))
        const data = await getItemsFromImages(formData)
        if (data && data.length > 0) {
          form.setValue('menuItems', data)
          setStep(3)
          toast.success(`Successfully extracted ${data.length} items!`)
        } else {
          toast.error('No items could be extracted.')
        }
      } catch (err: any) {
        toast.error(err.message || 'Failed to extract items')
      }
    })
  }

  const handleFinalSubmit = (data: UpsertRestaurantWithMenuForm) => {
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
                  toast.error(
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
