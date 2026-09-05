'use client'

import { GripVertical, Plus, Trash2, Utensils } from 'lucide-react'
import { useFieldArray, useFormContext } from 'react-hook-form'
import { Button } from '~/components/ui/button'
import { Input } from '~/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '~/components/ui/select'
import { getCountry, isCountryCode } from '~/lib/country'
import { currencyDigits, currencySymbol, moneyInputStep } from '~/lib/currency'
import { moneyString } from '~/lib/money'
import type { CreateRestaurantWithMenuForm } from '../../../actions/restaurants.validation'

const MENU_ITEM_TYPES = ['veg', 'non_veg', 'egg', 'vegan'] as const

const formatType = (type: string) => {
  if (type === 'non_veg') return 'Non-Veg'
  return type.charAt(0).toUpperCase() + type.slice(1)
}

export function ReviewItemsStep({
  isSaving,
  onBack
}: {
  isSaving: boolean
  onBack: () => void
}) {
  const {
    register,
    control,
    watch,
    setValue,
    formState: { errors }
  } = useFormContext<CreateRestaurantWithMenuForm>()

  const country = watch('country')
  const currencyCode = isCountryCode(country)
    ? getCountry(country).currencyCode
    : 'USD'

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'menuItems'
  })

  return (
    <div className="border-border bg-card flex h-full flex-col overflow-hidden rounded-lg border shadow-sm">
      <div className="border-border flex shrink-0 flex-col justify-between gap-4 border-b px-6 py-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold">Review Menu Items</h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Review the {fields.length} items extracted. Edit details or remove
            mistakes before finalizing.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() =>
            append({
              name: '',
              price: '',
              type: 'veg',
              category: { name: 'General' },
              description: ''
            })
          }
        >
          <Plus /> Add item
        </Button>
      </div>

      <div className="bg-muted/30 flex-1 overflow-y-auto">
        {fields.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 py-20 text-center">
            <div className="bg-muted border-border mb-4 flex h-14 w-14 items-center justify-center rounded-full border">
              <Utensils className="text-muted-foreground h-6 w-6" />
            </div>
            <h3 className="text-sm font-semibold">No items found</h3>
            <p className="text-muted-foreground mt-1 max-w-sm text-sm">
              The AI couldn&apos;t extract any items, or you skipped the upload.
              You can add items manually or create the restaurant empty.
            </p>
          </div>
        ) : (
          <div className="w-full min-w-200 px-6 py-5 md:px-8">
            <div className="text-muted-foreground border-border grid grid-cols-12 gap-4 border-b px-3 pb-3 text-xs font-semibold tracking-wider uppercase">
              <div className="col-span-4">Item Name</div>
              <div className="col-span-2">Price</div>
              <div className="col-span-3">Category</div>
              <div className="col-span-2">Type</div>
              <div className="col-span-1 text-right">Actions</div>
            </div>

            <div className="mt-3 space-y-2">
              {fields.map((field, index) => {
                const nameError = errors.menuItems?.[index]?.name?.message
                const priceError = errors.menuItems?.[index]?.price?.message

                return (
                  <div
                    key={field.id}
                    className="group border-border bg-card hover:border-ring/50 relative grid grid-cols-12 items-start gap-4 rounded-lg border p-3 transition-colors"
                  >
                    <div className="border-border bg-background absolute top-1/2 left-0 hidden -translate-x-1/2 -translate-y-1/2 cursor-move rounded border p-1 opacity-0 shadow-xs transition-opacity group-hover:opacity-100 md:flex">
                      <GripVertical className="text-muted-foreground h-4 w-4" />
                    </div>

                    <div className="col-span-12 flex flex-col justify-start md:col-span-4">
                      <Input
                        className={`hover:border-border focus-visible:border-ring h-9 border-transparent bg-transparent text-sm font-medium ${nameError ? 'border-destructive/50 bg-destructive/10' : ''}`}
                        placeholder="Item name"
                        {...register(`menuItems.${index}.name` as const)}
                      />
                      {nameError && (
                        <span className="text-destructive mt-1 px-2.5 text-xs">
                          {nameError}
                        </span>
                      )}
                    </div>

                    <div className="relative col-span-6 flex flex-col justify-start md:col-span-2">
                      <div className="relative">
                        <span className="text-muted-foreground absolute top-1/2 left-2.5 -translate-y-1/2 text-sm">
                          {currencySymbol(currencyCode)}
                        </span>
                        <Input
                          type="number"
                          inputMode="decimal"
                          step={moneyInputStep(currencyCode)}
                          className={`hover:border-border focus-visible:border-ring h-9 border-transparent bg-transparent pl-6 text-sm font-medium ${priceError ? 'border-destructive/50 bg-destructive/10' : ''}`}
                          placeholder={moneyString(
                            0,
                            currencyDigits(currencyCode)
                          )}
                          {...register(`menuItems.${index}.price` as const)}
                        />
                      </div>
                    </div>

                    <div className="col-span-6 flex flex-col justify-start md:col-span-3">
                      <Input
                        className={`hover:border-border focus-visible:border-ring h-9 border-transparent bg-transparent text-sm ${errors.menuItems?.[index]?.category?.name ? 'border-destructive/50 bg-destructive/10' : ''}`}
                        placeholder="Category"
                        {...register(
                          `menuItems.${index}.category.name` as const
                        )}
                      />
                      {errors.menuItems?.[index]?.category?.name && (
                        <span className="text-destructive mt-1 px-2.5 text-xs">
                          {errors.menuItems?.[index]?.category?.name?.message}
                        </span>
                      )}
                    </div>

                    <div className="col-span-10 flex flex-col justify-start md:col-span-2">
                      <Select
                        value={watch(`menuItems.${index}.type`)}
                        onValueChange={(val: any) =>
                          setValue(`menuItems.${index}.type`, val, {
                            shouldValidate: true
                          })
                        }
                      >
                        <SelectTrigger className="hover:border-border focus-visible:border-ring h-9 border-transparent bg-transparent text-sm">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {MENU_ITEM_TYPES.map(t => (
                            <SelectItem key={t} value={t} className="text-sm">
                              {formatType(t)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="col-span-2 flex h-9 items-center justify-end md:col-span-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        onClick={() => remove(index)}
                        aria-label={`Remove item ${index + 1}`}
                        className="text-muted-foreground hover:text-destructive"
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <div className="border-border flex shrink-0 flex-col-reverse items-center justify-between gap-3 border-t p-4 sm:flex-row sm:px-6">
        <Button variant="outline" type="button" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" disabled={isSaving}>
          {isSaving
            ? 'Creating restaurant and menu…'
            : 'Create restaurant & menu'}
        </Button>
      </div>
    </div>
  )
}
