import { z } from 'zod'
import { stringValidation } from '~/lib/validations'

/**
 * Schema for creating or updating a menu category.
 */
export const upsertCategorySchema = z.object({
  id: z.string().trim().optional(),
  restaurantId: stringValidation,
  name: stringValidation,
  description: z.string().trim().optional().or(z.literal('')),
  imageUrl: z
    .string()
    .trim()
    .url('Must be a valid URL')
    .optional()
    .or(z.literal('')),
  sortOrder: z.number().int().default(0)
})

export type UpsertCategoryForm = z.infer<typeof upsertCategorySchema>
