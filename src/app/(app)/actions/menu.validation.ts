import { z } from 'zod'
import { MAX_MENU_ITEM_IMAGES } from '~/lib/constants'
import { money } from '~/lib/money'
import {
  imageUrlStringValidation,
  isMoneyString,
  moneyStringValidation,
  optionalIdValidation,
  optionalStringValidation,
  optionalTextValidation,
  sortOrderValidation,
  stringValidation
} from '~/lib/validations'

/**
 * Schema for creating or updating a menu item.
 *
 * Prices travel as decimal text. The action checks the exact scale against
 * the restaurant currency once it has loaded it.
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
    price: moneyStringValidation,
    compareAtPrice: moneyStringValidation.optional().or(z.literal('')),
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
  // Compare only when both fields are money text. The field checks report
  // malformed text, and parsing it here would throw instead.
  .refine(
    data =>
      !isMoneyString(data.compareAtPrice) ||
      !isMoneyString(data.price) ||
      money(data.compareAtPrice).gte(money(data.price)),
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
