import { z } from 'zod'
import { MAX_MENU_ITEM_IMAGES } from '~/lib/constants'
import {
  imageUrlStringValidation,
  moneyAmountValidation,
  optionalIdValidation,
  optionalStringValidation,
  optionalTextValidation,
  sortOrderValidation,
  stringValidation
} from '~/lib/validations'

/**
 * Schema for creating or updating a menu item.
 */
export const upsertMenuItemSchema = z
  .object({
    id: optionalStringValidation,
    restaurantId: stringValidation,
    name: stringValidation,
    status: z.enum(['draft', 'active', 'archived']).default('draft'),
    type: z.enum(['veg', 'non_veg', 'egg', 'vegan']),
    categoryId: optionalIdValidation,
    description: optionalTextValidation,
    price: moneyAmountValidation,
    compareAtPrice: moneyAmountValidation.optional(),
    isAvailable: z.boolean().default(true),
    isFeatured: z.boolean().default(false),
    sortOrder: sortOrderValidation,
    isTaxable: z.boolean().default(true),
    taxClassId: optionalIdValidation,
    imageUrls: z
      .array(imageUrlStringValidation)
      .max(MAX_MENU_ITEM_IMAGES)
      .optional()
      .default([])
  })
  .refine(
    data =>
      data.compareAtPrice === undefined || data.compareAtPrice >= data.price,
    {
      message: 'Compare-at price must be greater than or equal to price',
      path: ['compareAtPrice']
    }
  )
  .refine(data => data.status !== 'active' || Boolean(data.categoryId), {
    message: 'Select a category before setting this item to Active.',
    path: ['categoryId']
  })

export type UpsertMenuItemForm = z.infer<typeof upsertMenuItemSchema>
