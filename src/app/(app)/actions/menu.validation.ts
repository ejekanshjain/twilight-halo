import { z } from 'zod'
import { MAX_IMAGE_URL_LENGTH, MAX_MENU_ITEM_IMAGES } from '~/lib/constants'
import {
  moneyAmountValidation,
  optionalTextValidation,
  sortOrderValidation,
  stringValidation
} from '~/lib/validations'

/**
 * Schema for creating or updating a menu item.
 */
export const upsertMenuItemSchema = z
  .object({
    id: z.string().trim().optional(),
    restaurantId: stringValidation,
    name: stringValidation,
    status: z.enum(['draft', 'active', 'archived']).default('draft'),
    type: z.enum(['veg', 'non_veg', 'egg', 'vegan']),
    categoryId: z.string().trim().optional().or(z.literal('')),
    description: optionalTextValidation,
    price: moneyAmountValidation,
    compareAtPrice: moneyAmountValidation.optional(),
    isAvailable: z.boolean().default(true),
    isFeatured: z.boolean().default(false),
    sortOrder: sortOrderValidation,
    isTaxable: z.boolean().default(true),
    taxClassId: z.string().trim().optional().or(z.literal('')),
    imageUrls: z
      .array(z.string().trim().max(MAX_IMAGE_URL_LENGTH))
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

export type UpsertMenuItemForm = z.infer<typeof upsertMenuItemSchema>
