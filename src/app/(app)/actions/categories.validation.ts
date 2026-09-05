import { z } from 'zod'
import {
  imageUrlValidation,
  optionalStringValidation,
  optionalTextValidation,
  sortOrderValidation,
  stringValidation
} from '~/lib/validations'

/**
 * Schema for creating or updating a menu category.
 */
export const upsertCategorySchema = z.object({
  id: optionalStringValidation,
  restaurantId: stringValidation,
  name: stringValidation,
  description: optionalTextValidation,
  imageUrl: imageUrlValidation,
  sortOrder: sortOrderValidation
})

export type UpsertCategoryForm = z.infer<typeof upsertCategorySchema>
