import { z } from 'zod'
import {
  optionalStringValidation,
  optionalTextValidation,
  stringValidation,
  taxRatePercentValidation
} from '~/lib/validations'

export const upsertTaxRateSchema = z.object({
  name: stringValidation,
  rate: taxRatePercentValidation
})

export const upsertTaxClassSchema = z.object({
  id: optionalStringValidation,
  restaurantId: stringValidation,
  name: stringValidation,
  description: optionalTextValidation,
  isDefault: z.boolean().default(false),
  includedInPrice: z.boolean().default(false),
  isActive: z.boolean().default(true),
  rates: z
    .array(upsertTaxRateSchema)
    .min(1, 'Add at least one tax rate to this class')
})

export type UpsertTaxClassForm = z.infer<typeof upsertTaxClassSchema>
