import { z } from 'zod'
import {
  optionalSlugValidation,
  stringValidation,
  tableCapacityValidation
} from '~/lib/validations'

/**
 * Schema for creating or updating a restaurant table.
 */
export const upsertTableSchema = z.object({
  id: z.string().trim().optional(),
  restaurantId: stringValidation,
  name: stringValidation,
  capacity: tableCapacityValidation,
  slug: optionalSlugValidation,
  isActive: z.boolean().default(true)
})

export type UpsertTableForm = z.infer<typeof upsertTableSchema>
