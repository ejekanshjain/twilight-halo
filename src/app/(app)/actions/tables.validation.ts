import { z } from 'zod'
import { stringValidation } from '~/lib/validations'

/**
 * Schema for creating or updating a restaurant table.
 */
export const upsertTableSchema = z.object({
  id: z.string().trim().optional(),
  restaurantId: stringValidation,
  name: stringValidation,
  capacity: z.number().int().min(1, 'Capacity must be at least 1').default(4),
  slug: z.string().trim().optional(),
  isActive: z.boolean().default(true)
})

export type UpsertTableForm = z.infer<typeof upsertTableSchema>
