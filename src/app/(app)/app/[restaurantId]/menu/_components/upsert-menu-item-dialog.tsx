'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '~/components/ui/select'
import { Textarea } from '~/components/ui/textarea'
import { MAX_MENU_ITEM_IMAGES } from '~/lib/constants'
import { currencyDigits, moneyInputStep } from '~/lib/currency'
import { moneyString } from '~/lib/money'
import {
  toastErrorMessage,
  toastIfActionFailed,
  toastSuccessMessage
} from '~/lib/toast-message'
import { FileUpload } from '../../../../../../components/file-upload'
import {
  getMenuItemImagesAction,
  upsertMenuItemAction
} from '../../../../actions/menu'
import {
  upsertMenuItemSchema,
  type UpsertMenuItemForm
} from '../../../../actions/menu.validation'
import { useRestaurantContext } from '../../../_components/restaurant-context'

interface UpsertMenuItemDialogProps {
  restaurantId: string
  categories: any[]
  taxClasses: Array<{
    id: string
    name: string
    isDefault?: boolean
    isActive: boolean
  }>
  item?: any
  children: React.ReactNode
}

const ITEM_TYPES = [
  { label: 'Veg', value: 'veg' },
  { label: 'Non-Veg', value: 'non_veg' },
  { label: 'Egg', value: 'egg' },
  { label: 'Vegan', value: 'vegan' }
] as const

const ITEM_STATUS = [
  { label: 'Draft', value: 'draft' },
  { label: 'Active', value: 'active' },
  { label: 'Archived', value: 'archived' }
] as const

export function UpsertMenuItemDialog({
  restaurantId,
  categories,
  taxClasses,
  item,
  children
}: UpsertMenuItemDialogProps) {
  const queryClient = useQueryClient()
  const [open, setOpen] = useState(false)
  const [imageSlots, setImageSlots] = useState<
    { id: string; key: string | null; currentUrl?: string | null }[]
  >([])
  const slotCounter = useRef(0)
  const { currencyCode } = useRestaurantContext()
  const digits = currencyDigits(currencyCode)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
    setValue,
    control
  } = useForm<UpsertMenuItemForm>({
    resolver: zodResolver(upsertMenuItemSchema) as any,
    defaultValues: {
      id: item?.id,
      restaurantId: restaurantId,
      name: item?.name || '',
      description: item?.description || '',
      price: item?.price ? moneyString(item.price, digits) : '',
      compareAtPrice: item?.compareAtPrice
        ? moneyString(item.compareAtPrice, digits)
        : '',
      type: (item?.type as any) || 'veg',
      status: (item?.status as any) || 'draft',
      categoryId: item?.categoryId || '',
      isAvailable: item?.isAvailable ?? true,
      isFeatured: item?.isFeatured ?? false,
      sortOrder: item?.sortOrder ?? 0,
      isTaxable: item?.isTaxable ?? true,
      taxClassId:
        item?.taxClassId ||
        taxClasses.find(t => t.isDefault && t.isActive)?.id ||
        ''
    }
  })

  const categoryId = useWatch({ control, name: 'categoryId' })
  const itemType = useWatch({ control, name: 'type' })
  const status = useWatch({ control, name: 'status' })
  const isTaxable = useWatch({ control, name: 'isTaxable' })
  const taxClassId = useWatch({ control, name: 'taxClassId' })
  const isAvailable = useWatch({ control, name: 'isAvailable' })
  const isFeatured = useWatch({ control, name: 'isFeatured' })

  // Seed the form once per open. `item` and `taxClasses` are fresh identities
  // on every background refetch, so depending on them would reset each field
  // back to the stored values while the user is still typing.
  useEffect(() => {
    if (!open) return

    reset({
      id: item?.id,
      restaurantId: restaurantId,
      name: item?.name || '',
      description: item?.description || '',
      price: item?.price ? moneyString(item.price, digits) : '',
      compareAtPrice: item?.compareAtPrice
        ? moneyString(item.compareAtPrice, digits)
        : '',
      type: (item?.type as any) || 'veg',
      status: (item?.status as any) || 'draft',
      categoryId: item?.categoryId || '',
      isAvailable: item?.isAvailable ?? true,
      isFeatured: item?.isFeatured ?? false,
      sortOrder: item?.sortOrder ?? 0,
      isTaxable: item?.isTaxable ?? true,
      taxClassId:
        item?.taxClassId ||
        taxClasses.find(t => t.isDefault && t.isActive)?.id ||
        ''
    })

    if (!item?.id) return

    let cancelled = false
    getMenuItemImagesAction({ menuItemId: item.id, restaurantId }).then(
      result => {
        if (cancelled) return
        const images = result?.data ?? []
        setImageSlots(
          images.map(img => ({
            id: `existing-${slotCounter.current++}`,
            key: img.key,
            currentUrl: img.resolvedUrl
          }))
        )
      }
    )
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, item?.id, reset])

  function handleOpenChange(next: boolean) {
    // Clear image slots in the open/close event so create mode starts empty
    // and edit mode does not flash stale images before the fetch returns.
    if (!next || !item?.id) {
      setImageSlots([])
    }
    setOpen(next)
  }

  async function onSubmit(values: UpsertMenuItemForm) {
    try {
      const result = await upsertMenuItemAction({
        ...values,
        imageUrls: imageSlots.filter(s => s.key).map(s => s.key!)
      })

      if (toastIfActionFailed(result)) return

      toastSuccessMessage(
        item ? 'Item updated successfully' : 'Item created successfully'
      )
      setOpen(false)
      queryClient.invalidateQueries({
        queryKey: [`menu-items-${restaurantId}`]
      })
    } catch {
      toastErrorMessage()
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-150">
        <DialogHeader className="border-border shrink-0 border-b px-6 pt-6 pb-4">
          <DialogTitle>{item ? 'Edit Menu Item' : 'Add Menu Item'}</DialogTitle>
          <DialogDescription>
            {item
              ? 'Update your item details here.'
              : 'Add a new item to your menu.'}
          </DialogDescription>
        </DialogHeader>

        <form
          onSubmit={handleSubmit(onSubmit)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto px-6 py-5 sm:grid-cols-2">
            <div className="col-span-1 space-y-4 sm:col-span-2">
              <Field orientation="vertical">
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    Item Name
                  </FieldTitle>
                  <Input
                    placeholder="e.g. Margherita Pizza"
                    {...register('name')}
                    aria-invalid={!!errors.name}
                  />
                  <FieldError
                    errors={[errors.name]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <Field orientation="vertical">
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    Description
                  </FieldTitle>
                  <Textarea
                    placeholder="Describe your dish…"
                    className="resize-none"
                    {...register('description')}
                    aria-invalid={!!errors.description}
                  />
                  <FieldError
                    errors={[errors.description]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>

              <div className="space-y-2">
                <p className="text-foreground text-[13px] font-semibold">
                  Images
                </p>
                <div className="flex flex-wrap gap-3">
                  {imageSlots.map(slot => (
                    <FileUpload
                      key={slot.id}
                      accept="image/*"
                      restaurantId={restaurantId}
                      currentUrl={slot.currentUrl}
                      className="w-24"
                      sizes="96px"
                      onClientUploadFinish={key => {
                        if (key === null) {
                          setImageSlots(prev =>
                            prev.filter(s => s.id !== slot.id)
                          )
                        } else {
                          setImageSlots(prev =>
                            prev.map(s =>
                              s.id === slot.id ? { ...s, key } : s
                            )
                          )
                        }
                      }}
                    />
                  ))}
                </div>
                {imageSlots.length < MAX_MENU_ITEM_IMAGES && (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8"
                    onClick={() =>
                      setImageSlots(prev => [
                        ...prev,
                        { id: `new-${slotCounter.current++}`, key: null }
                      ])
                    }
                  >
                    <Plus className="mr-1.5 h-3.5 w-3.5" />
                    Add image
                  </Button>
                )}
              </div>
            </div>

            <Field orientation="vertical">
              <FieldContent>
                <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                  Price ({currencyCode})
                </FieldTitle>
                <Input
                  type="number"
                  inputMode="decimal"
                  step={moneyInputStep(currencyCode)}
                  {...register('price')}
                  aria-invalid={!!errors.price}
                />
                <FieldDescription className="mt-1.5 text-[12px]">
                  {digits === 0
                    ? `${currencyCode} prices have no decimal places.`
                    : `${currencyCode} prices use up to ${digits} decimal places.`}
                </FieldDescription>
                <FieldError
                  errors={[errors.price]}
                  className="mt-1.5 text-[13px]"
                />
              </FieldContent>
            </Field>

            <Field orientation="vertical">
              <FieldContent>
                <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                  Compare-at Price ({currencyCode})
                </FieldTitle>
                <Input
                  type="number"
                  inputMode="decimal"
                  step={moneyInputStep(currencyCode)}
                  {...register('compareAtPrice')}
                  aria-invalid={!!errors.compareAtPrice}
                />
                <FieldDescription className="mt-1.5 text-[12px]">
                  Guests see this crossed out next to the selling price. Leave
                  it blank to show the selling price only.
                </FieldDescription>
                <FieldError
                  errors={[errors.compareAtPrice]}
                  className="mt-1.5 text-[13px]"
                />
              </FieldContent>
            </Field>

            <Field orientation="vertical">
              <FieldContent>
                <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                  Category{status === 'active' ? ' *' : ''}
                </FieldTitle>
                <Select
                  value={categoryId || undefined}
                  onValueChange={val =>
                    setValue('categoryId', val, { shouldValidate: true })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Select category" />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map(cat => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError
                  errors={[errors.categoryId]}
                  className="mt-1.5 text-[13px]"
                />
              </FieldContent>
            </Field>

            <Field orientation="vertical">
              <FieldContent>
                <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                  Item Type
                </FieldTitle>
                <Select
                  value={itemType}
                  onValueChange={(val: any) => setValue('type', val)}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ITEM_TYPES.map(type => (
                      <SelectItem key={type.value} value={type.value}>
                        {type.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError
                  errors={[errors.type]}
                  className="mt-1.5 text-[13px]"
                />
              </FieldContent>
            </Field>

            <Field orientation="vertical">
              <FieldContent>
                <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                  Status
                </FieldTitle>
                <Select
                  value={status}
                  onValueChange={(val: any) =>
                    setValue('status', val, { shouldValidate: true })
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ITEM_STATUS.map(status => (
                      <SelectItem key={status.value} value={status.value}>
                        {status.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <FieldError
                  errors={[errors.status]}
                  className="mt-1.5 text-[13px]"
                />
              </FieldContent>
            </Field>

            <div className="col-span-1 space-y-4 sm:col-span-2">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="flex items-center gap-2.5 rounded-lg border px-3 py-2.5">
                  <Checkbox
                    id="isAvailable"
                    checked={!!isAvailable}
                    onCheckedChange={checked =>
                      setValue('isAvailable', !!checked, {
                        shouldValidate: true
                      })
                    }
                  />
                  <div className="flex flex-col gap-0.5">
                    <Label
                      htmlFor="isAvailable"
                      className="cursor-pointer text-sm font-medium"
                    >
                      Available
                    </Label>
                    <span className="text-muted-foreground text-[11px] leading-tight">
                      Show on menu
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 rounded-lg border px-3 py-2.5">
                  <Checkbox
                    id="isFeatured"
                    checked={!!isFeatured}
                    onCheckedChange={checked =>
                      setValue('isFeatured', !!checked, {
                        shouldValidate: true
                      })
                    }
                  />
                  <div className="flex flex-col gap-0.5">
                    <Label
                      htmlFor="isFeatured"
                      className="cursor-pointer text-sm font-medium"
                    >
                      Featured
                    </Label>
                    <span className="text-muted-foreground text-[11px] leading-tight">
                      Highlight item
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 rounded-lg border px-3 py-2.5">
                  <Checkbox
                    id="isTaxable"
                    checked={!!isTaxable}
                    onCheckedChange={checked => {
                      const next = !!checked
                      setValue('isTaxable', next, { shouldValidate: true })

                      if (!next) {
                        setValue('taxClassId', '', { shouldValidate: true })
                      } else if (!taxClassId) {
                        const defaultId = taxClasses.find(
                          t => t.isDefault && t.isActive
                        )?.id
                        if (defaultId) {
                          setValue('taxClassId', defaultId, {
                            shouldValidate: true
                          })
                        }
                      }
                    }}
                  />
                  <div className="flex flex-col gap-0.5">
                    <Label
                      htmlFor="isTaxable"
                      className="cursor-pointer text-sm font-medium"
                    >
                      Taxable
                    </Label>
                    <span className="text-muted-foreground text-[11px] leading-tight">
                      Apply tax
                    </span>
                  </div>
                </div>
              </div>

              <Field orientation="vertical">
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    Tax Class
                  </FieldTitle>
                  <Select
                    value={taxClassId || undefined}
                    onValueChange={val => setValue('taxClassId', val)}
                    disabled={!isTaxable}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue
                        placeholder={
                          isTaxable ? 'Select tax class' : 'Taxable is disabled'
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {taxClasses
                        .filter(tc => tc.isActive || tc.id === taxClassId)
                        .map(tc => (
                          <SelectItem key={tc.id} value={tc.id}>
                            {tc.name}
                            {!tc.isActive ? ' (inactive)' : ''}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                  <FieldError
                    errors={[errors.taxClassId]}
                    className="mt-1.5 text-[13px]"
                  />
                </FieldContent>
              </Field>
            </div>
          </div>

          <div className="border-border bg-popover shrink-0 border-t px-6 py-4">
            <DialogFooter>
              <Button type="submit" disabled={isSubmitting} className="w-full">
                {isSubmitting ? 'Saving…' : 'Save'}
              </Button>
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
