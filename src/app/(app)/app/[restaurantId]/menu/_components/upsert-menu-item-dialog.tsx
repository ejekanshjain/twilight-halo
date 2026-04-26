'use client'

import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { ImageIcon, Plus, X } from 'lucide-react'
import { useEffect, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { toast } from 'sonner'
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
import {
  getMenuItemImagesAction,
  upsertMenuItemAction
} from '../../../../actions/menu'
import {
  upsertMenuItemSchema,
  type UpsertMenuItemForm
} from '../../../../actions/menu.validation'
import { useRestaurantContext } from '../../../components/restaurant-context'

interface UpsertMenuItemDialogProps {
  restaurantId: string
  categories: any[]
  taxClasses: Array<{ id: string; name: string; isDefault?: boolean }>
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
  const [imageUrls, setImageUrls] = useState<string[]>([])
  const { currencyCode } = useRestaurantContext()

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
      price: item?.price ? parseFloat(item.price) : 0,
      type: (item?.type as any) || 'veg',
      status: (item?.status as any) || 'draft',
      categoryId: item?.categoryId || '',
      isAvailable: item?.isAvailable ?? true,
      isFeatured: item?.isFeatured ?? false,
      sortOrder: item?.sortOrder ?? 0,
      isTaxable: item?.isTaxable ?? true,
      taxClassId:
        item?.taxClassId || taxClasses.find(t => t.isDefault)?.id || ''
    }
  })

  const categoryId = useWatch({ control, name: 'categoryId' })
  const itemType = useWatch({ control, name: 'type' })
  const status = useWatch({ control, name: 'status' })
  const isTaxable = useWatch({ control, name: 'isTaxable' })
  const taxClassId = useWatch({ control, name: 'taxClassId' })
  const isAvailable = useWatch({ control, name: 'isAvailable' })
  const isFeatured = useWatch({ control, name: 'isFeatured' })

  useEffect(() => {
    if (open) {
      reset({
        id: item?.id,
        restaurantId: restaurantId,
        name: item?.name || '',
        description: item?.description || '',
        price: item?.price ? parseFloat(item.price) : 0,
        type: (item?.type as any) || 'veg',
        status: (item?.status as any) || 'draft',
        categoryId: item?.categoryId || '',
        isAvailable: item?.isAvailable ?? true,
        isFeatured: item?.isFeatured ?? false,
        sortOrder: item?.sortOrder ?? 0,
        isTaxable: item?.isTaxable ?? true,
        taxClassId:
          item?.taxClassId || taxClasses.find(t => t.isDefault)?.id || ''
      })

      if (item?.id) {
        getMenuItemImagesAction({ menuItemId: item.id, restaurantId }).then(
          result => {
            setImageUrls(result?.data ?? [])
          }
        )
      } else {
        setImageUrls([])
      }
    }
  }, [open, item, restaurantId, reset, taxClasses])

  async function onSubmit(values: UpsertMenuItemForm) {
    try {
      const result = await upsertMenuItemAction({
        ...values,
        imageUrls: imageUrls.filter(url => url.trim() !== '')
      })

      if (result?.validationErrors) {
        toast.error('Please check your input.')
        return
      }

      if (result?.serverError) {
        toast.error(result.serverError)
        return
      }

      toast.success(
        item ? 'Item updated successfully' : 'Item created successfully'
      )
      setOpen(false)
      queryClient.invalidateQueries({
        queryKey: [`menu-items-${restaurantId}`]
      })
    } catch (error) {
      toast.error('An unexpected error occurred.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{children}</DialogTrigger>
      <DialogContent className="flex max-h-[90vh] flex-col sm:max-w-150">
        <DialogHeader className="shrink-0">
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
          <div className="grid flex-1 grid-cols-1 gap-6 overflow-y-auto py-2 sm:grid-cols-2">
            <div className="col-span-1 space-y-4 sm:col-span-2">
              <Field orientation="vertical">
                <FieldContent>
                  <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                    Item Name
                  </FieldTitle>
                  <Input
                    placeholder="e.g. Paneer Tikka"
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
                    placeholder="Describe your dish..."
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
                <div className="space-y-2">
                  {imageUrls.map((url, index) => (
                    <div key={index} className="flex items-center gap-2">
                      <div className="bg-muted flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-md border">
                        {url.trim() ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={url}
                            alt=""
                            className="h-full w-full object-cover"
                            onError={e => {
                              e.currentTarget.style.display = 'none'
                              if (e.currentTarget.nextElementSibling) {
                                ;(
                                  e.currentTarget
                                    .nextElementSibling as HTMLElement
                                ).style.display = 'flex'
                              }
                            }}
                          />
                        ) : null}
                        {!url.trim() ? (
                          <ImageIcon className="text-muted-foreground h-4 w-4" />
                        ) : null}
                      </div>
                      <Input
                        placeholder="https://example.com/image.jpg"
                        value={url}
                        onChange={e => {
                          const next = [...imageUrls]
                          next[index] = e.target.value
                          setImageUrls(next)
                        }}
                        className="h-9 flex-1 text-sm"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() =>
                          setImageUrls(imageUrls.filter((_, i) => i !== index))
                        }
                      >
                        <X className="h-4 w-4" />
                        <span className="sr-only">Remove image</span>
                      </Button>
                    </div>
                  ))}
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8"
                  onClick={() => setImageUrls([...imageUrls, ''])}
                >
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  Add image
                </Button>
              </div>
            </div>

            <Field orientation="vertical">
              <FieldContent>
                <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                  Price ({currencyCode})
                </FieldTitle>
                <Input
                  type="number"
                  step="0.01"
                  {...register('price', { valueAsNumber: true })}
                  aria-invalid={!!errors.price}
                />
                <FieldError
                  errors={[errors.price]}
                  className="mt-1.5 text-[13px]"
                />
              </FieldContent>
            </Field>

            <Field orientation="vertical">
              <FieldContent>
                <FieldTitle className="text-foreground mb-1.5 text-[13px] font-semibold">
                  Category
                </FieldTitle>
                <Select
                  value={categoryId || undefined}
                  onValueChange={val => setValue('categoryId', val)}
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
                  onValueChange={(val: any) => setValue('status', val)}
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
                        const defaultId = taxClasses.find(t => t.isDefault)?.id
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
                      {taxClasses.map(tc => (
                        <SelectItem key={tc.id} value={tc.id}>
                          {tc.name}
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

          <div className="shrink-0 pt-2">
            <DialogFooter>
              <Button type="submit" disabled={isSubmitting} className="w-full">
                {isSubmitting ? 'Saving...' : 'Save Menu Item'}
              </Button>
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
