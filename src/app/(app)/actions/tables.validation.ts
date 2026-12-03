import { z } from 'zod'
import {
  optionalStringValidation,
  stringValidation,
  tableCapacityValidation
} from '~/lib/validations'

/**
 * Schema for creating or updating a restaurant table.
 */
export const upsertTableSchema = z.object({
  id: optionalStringValidation,
  restaurantId: stringValidation,
  name: stringValidation,
  capacity: tableCapacityValidation,
  isActive: z.boolean().default(true)
})

export type UpsertTableForm = z.infer<typeof upsertTableSchema>
