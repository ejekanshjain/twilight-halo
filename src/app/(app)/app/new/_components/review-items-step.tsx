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
import type { UpsertRestaurantWithMenuForm } from '../../../actions/restaurants.validation'

const MENU_ITEM_TYPES = ['veg', 'non_veg', 'egg', 'vegan'] as const

// Helper to format the type nicely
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
  } = useFormContext<UpsertRestaurantWithMenuForm>()

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'menuItems'
  })

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      {/* Fixed Header */}
      <div className="z-10 flex shrink-0 flex-col justify-between gap-4 border-b border-gray-200 bg-white px-6 py-5 sm:flex-row sm:items-center md:px-8">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Review Menu Items</h2>
          <p className="mt-1 text-sm text-gray-500">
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
          className="h-10 border-gray-200 px-4 text-sm font-semibold whitespace-nowrap text-gray-700 shadow-sm transition-colors hover:bg-gray-50"
        >
          <Plus className="mr-2 h-4 w-4 text-gray-500" /> Add Item
        </Button>
      </div>

      {/* Scrollable List Content */}
      <div className="flex-1 overflow-y-auto scroll-smooth bg-gray-50/30">
        {fields.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-4 py-20 text-center">
            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full border border-gray-200 bg-gray-100">
              <Utensils className="h-8 w-8 text-gray-400" />
            </div>
            <h3 className="text-lg font-semibold text-gray-900">
              No items found
            </h3>
            <p className="mt-2 max-w-sm text-sm text-gray-500">
              The AI couldn't extract any items, or you skipped the upload. You
              can add items manually or create the restaurant empty.
            </p>
          </div>
        ) : (
          <div className="w-full min-w-[800px] px-6 py-6 md:px-8">
            {/* Table Header (Hidden on small mobile, visible on desktop/tablet) */}
            <div className="grid grid-cols-12 gap-4 border-b border-gray-200 px-4 pb-3 text-xs font-semibold tracking-wider text-gray-500 uppercase">
              <div className="col-span-4">Item Name</div>
              <div className="col-span-2">Price</div>
              <div className="col-span-3">Category</div>
              <div className="col-span-2">Type</div>
              <div className="col-span-1 text-right">Actions</div>
            </div>

            {/* List Rows */}
            <div className="mt-4 space-y-3">
              {fields.map((field, index) => {
                const nameError = errors.menuItems?.[index]?.name?.message
                const priceError = errors.menuItems?.[index]?.price?.message

                return (
                  <div
                    key={field.id}
                    className="group relative grid grid-cols-12 items-start gap-4 rounded-xl border border-gray-200 bg-white p-3 shadow-sm transition-all hover:border-gray-300 hover:shadow-md"
                  >
                    {/* Drag Handle (Visual Only for now, but gives table feel) */}
                    <div className="absolute top-1/2 left-0 hidden -translate-x-1/2 -translate-y-1/2 cursor-move rounded-md border border-gray-200 bg-white p-1 opacity-0 shadow-sm transition-opacity group-hover:opacity-100 md:flex">
                      <GripVertical className="h-4 w-4 text-gray-400" />
                    </div>

                    {/* Name */}
                    <div className="col-span-12 flex flex-col justify-start md:col-span-4">
                      <Input
                        className={`h-10 w-full border-transparent bg-transparent text-sm font-medium transition-all hover:border-gray-200 focus:border-gray-300 focus:bg-white focus:ring-2 focus:ring-gray-100 ${nameError ? 'border-red-300 bg-red-50/50 focus:border-red-500' : ''}`}
                        placeholder="Item name"
                        {...register(`menuItems.${index}.name` as const)}
                      />
                      {nameError && (
                        <span className="mt-1 px-3 text-[11px] text-red-500">
                          {nameError}
                        </span>
                      )}
                    </div>

                    {/* Price */}
                    <div className="relative col-span-6 flex flex-col justify-start md:col-span-2">
                      <div className="relative">
                        <span className="absolute top-1/2 left-3 -translate-y-1/2 text-sm font-medium text-gray-400">
                          ₹
                        </span>
                        <Input
                          type="number"
                          step="0.01"
                          className={`h-10 w-full border-transparent bg-transparent pl-7 text-sm font-medium transition-all hover:border-gray-200 focus:border-gray-300 focus:bg-white focus:ring-2 focus:ring-gray-100 ${priceError ? 'border-red-300 bg-red-50/50 focus:border-red-500' : ''}`}
                          placeholder="0.00"
                          {...register(`menuItems.${index}.price` as const, {
                            valueAsNumber: true
                          })}
                        />
                      </div>
                    </div>

                    {/* Category */}
                    <div className="col-span-6 flex flex-col justify-start md:col-span-3">
                      <Input
                        className={`h-10 w-full border-transparent bg-transparent text-sm text-gray-600 transition-all hover:border-gray-200 focus:border-gray-300 focus:bg-white focus:ring-2 focus:ring-gray-100 ${errors.menuItems?.[index]?.category?.name ? 'border-red-300 bg-red-50/50 focus:border-red-500' : ''}`}
                        placeholder="Category (e.g. Starters)"
                        {...register(
                          `menuItems.${index}.category.name` as const
                        )}
                      />
                      {errors.menuItems?.[index]?.category?.name && (
                        <span className="mt-1 px-3 text-[11px] text-red-500">
                          {errors.menuItems?.[index]?.category?.name?.message}
                        </span>
                      )}
                    </div>

                    {/* Type Select */}
                    <div className="col-span-10 flex flex-col justify-start md:col-span-2">
                      <Select
                        value={watch(`menuItems.${index}.type`)}
                        onValueChange={(val: any) =>
                          setValue(`menuItems.${index}.type`, val, {
                            shouldValidate: true
                          })
                        }
                      >
                        <SelectTrigger className="h-10 w-full border-transparent bg-transparent text-sm font-medium transition-all hover:border-gray-200 focus:bg-white focus:ring-2 focus:ring-gray-100">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="rounded-xl border-gray-200 shadow-lg">
                          {MENU_ITEM_TYPES.map(t => (
                            <SelectItem key={t} value={t} className="text-sm">
                              {formatType(t)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {/* Delete Action */}
                    <div className="col-span-2 flex h-10 items-center justify-end pr-2 md:col-span-1">
                      <button
                        type="button"
                        onClick={() => remove(index)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 focus:ring-2 focus:ring-red-100 focus:outline-none"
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

      {/* Persistent Bottom Action Bar */}
      <div className="z-10 flex shrink-0 flex-col-reverse items-center justify-between gap-3 border-t border-gray-200 bg-white p-4 shadow-[0_-4px_16px_rgba(0,0,0,0.02)] sm:flex-row sm:px-8">
        <Button
          variant="outline"
          type="button"
          onClick={onBack}
          className="h-11 w-full rounded-xl border-gray-200 px-6 text-[14px] font-semibold text-gray-700 transition-colors hover:bg-gray-50 hover:text-gray-900 sm:w-auto"
        >
          Back
        </Button>

        <Button
          type="submit"
          disabled={isSaving}
          className="h-11 w-full rounded-xl bg-gray-900 px-8 text-[14px] font-semibold text-white shadow-sm transition-colors hover:bg-gray-800 disabled:bg-gray-200 disabled:text-gray-400 sm:w-auto"
        >
          {isSaving ? 'Creating everything...' : 'Create Restaurant & Menu'}
        </Button>
      </div>
    </div>
  )
}
