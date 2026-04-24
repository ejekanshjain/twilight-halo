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
import { formatCurrency } from '~/lib/format-currency'
import type { UpsertRestaurantWithMenuForm } from '../../../actions/restaurants.validation'

const MENU_ITEM_TYPES = ['veg', 'non_veg', 'egg', 'vegan'] as const

const formatType = (type: string) => {
  if (type === 'non_veg') return 'Non-Veg'
  return type.charAt(0).toUpperCase() + type.slice(1)
}

const currencyPrefixFromCode = (currencyCode: string) => {
  const formatted = formatCurrency(currencyCode, 0)
  const prefix = formatted.replace(/[0-9\s.,-].*$/, '').trim()
  return prefix || currencyCode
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
  } = useFormContext<UpsertRestaurantWithMenuForm>()

  const currencyCode = watch('currencyCode') || 'USD'

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'menuItems'
  })

  return (
    <div className="border-border bg-card flex h-full flex-col overflow-hidden rounded-2xl border shadow-sm">
      <div className="border-border bg-card z-10 flex shrink-0 flex-col justify-between gap-4 border-b px-6 py-5 sm:flex-row sm:items-center md:px-8">
        <div>
          <h2 className="text-foreground text-xl font-bold">
            Review Menu Items
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Review the {fields.length} items extracted. Edit details or remove
            mistakes before finalizing.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() =>
            append({
              name: '',
              price: 0,
              type: 'veg',
              category: { name: 'General' },
              description: ''
            })
          }
          className="h-10 px-4 text-sm font-semibold whitespace-nowrap shadow-sm"
        >
          <Plus className="text-muted-foreground mr-2 h-4 w-4" /> Add Item
        </Button>
      </div>

      <div className="bg-muted/30 flex-1 overflow-y-auto scroll-smooth">
        {fields.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 py-20 text-center">
            <div className="bg-muted border-border mb-4 flex h-16 w-16 items-center justify-center rounded-full border">
              <Utensils className="text-muted-foreground/70 h-8 w-8" />
            </div>
            <h3 className="text-foreground text-lg font-semibold">
              No items found
            </h3>
            <p className="text-muted-foreground mt-2 max-w-sm text-sm">
              The AI couldn't extract any items, or you skipped the upload. You
              can add items manually or create the restaurant empty.
            </p>
          </div>
        ) : (
          <div className="w-full min-w-200 px-6 py-6 md:px-8">
            <div className="text-muted-foreground border-border grid grid-cols-12 gap-4 border-b px-4 pb-3 text-xs font-semibold tracking-wider uppercase">
              <div className="col-span-4">Item Name</div>
              <div className="col-span-2">Price</div>
              <div className="col-span-3">Category</div>
              <div className="col-span-2">Type</div>
              <div className="col-span-1 text-right">Actions</div>
            </div>

            <div className="mt-4 space-y-3">
              {fields.map((field, index) => {
                const nameError = errors.menuItems?.[index]?.name?.message
                const priceError = errors.menuItems?.[index]?.price?.message

                return (
                  <div
                    key={field.id}
                    className="group border-border bg-card hover:border-ring/50 relative grid grid-cols-12 items-start gap-4 rounded-xl border p-3 shadow-sm transition-all hover:shadow-md"
                  >
                    <div className="border-border bg-background absolute top-1/2 left-0 hidden -translate-x-1/2 -translate-y-1/2 cursor-move rounded-md border p-1 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 md:flex">
                      <GripVertical className="text-muted-foreground h-4 w-4" />
                    </div>

                    <div className="col-span-12 flex flex-col justify-start md:col-span-4">
                      <Input
                        className={`hover:border-border focus:border-ring focus:bg-background focus:ring-ring/20 h-10 w-full border-transparent bg-transparent text-sm font-medium transition-all focus:ring-2 ${nameError ? 'border-destructive/50 bg-destructive/10 focus:border-destructive' : ''}`}
                        placeholder="Item name"
                        {...register(`menuItems.${index}.name` as const)}
                      />
                      {nameError && (
                        <span className="text-destructive mt-1 px-3 text-[11px]">
                          {nameError}
                        </span>
                      )}
                    </div>

                    <div className="relative col-span-6 flex flex-col justify-start md:col-span-2">
                      <div className="relative">
                        <span className="text-muted-foreground absolute top-1/2 left-3 -translate-y-1/2 text-sm font-medium">
                          {currencyPrefixFromCode(currencyCode)}
                        </span>
                        <Input
                          type="number"
                          step="0.01"
                          className={`hover:border-border focus:border-ring focus:bg-background focus:ring-ring/20 h-10 w-full border-transparent bg-transparent pl-7 text-sm font-medium transition-all focus:ring-2 ${priceError ? 'border-destructive/50 bg-destructive/10 focus:border-destructive' : ''}`}
                          placeholder="0.00"
                          {...register(`menuItems.${index}.price` as const, {
                            valueAsNumber: true
                          })}
                        />
                      </div>
                    </div>

                    <div className="col-span-6 flex flex-col justify-start md:col-span-3">
                      <Input
                        className={`hover:border-border focus:border-ring focus:bg-background focus:ring-ring/20 h-10 w-full border-transparent bg-transparent text-sm transition-all focus:ring-2 ${errors.menuItems?.[index]?.category?.name ? 'border-destructive/50 bg-destructive/10 focus:border-destructive' : ''}`}
                        placeholder="Category (e.g. Starters)"
                        {...register(
                          `menuItems.${index}.category.name` as const
                        )}
                      />
                      {errors.menuItems?.[index]?.category?.name && (
                        <span className="text-destructive mt-1 px-3 text-[11px]">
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
                        <SelectTrigger className="hover:border-border focus:bg-background focus:ring-ring/20 h-10 w-full border-transparent bg-transparent text-sm font-medium transition-all focus:ring-2">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="border-border rounded-xl shadow-lg">
                          {MENU_ITEM_TYPES.map(t => (
                            <SelectItem key={t} value={t} className="text-sm">
                              {formatType(t)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="col-span-2 flex h-10 items-center justify-end pr-2 md:col-span-1">
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus:ring-destructive/20 flex h-8 w-8 items-center justify-center rounded-lg transition-colors focus:ring-2 focus:outline-none"
                        aria-label={`Remove item ${index + 1}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}
      </div>

      <div className="border-border bg-card z-10 flex shrink-0 flex-col-reverse items-center justify-between gap-3 border-t p-4 shadow-sm sm:flex-row sm:px-8">
        <Button
          variant="outline"
          type="button"
          onClick={onBack}
          className="h-11 w-full rounded-xl px-6 text-[14px] font-semibold sm:w-auto"
        >
          Back
        </Button>

        <Button
          type="submit"
          disabled={isSaving}
          className="h-11 w-full rounded-xl px-8 text-[14px] font-semibold sm:w-auto"
        >
          {isSaving ? 'Creating everything...' : 'Create Restaurant & Menu'}
        </Button>
      </div>
    </div>
  )
}
