import { z } from 'zod'
import { stringValidation, taxRatePercentValidation } from '~/lib/validations'

export const upsertTaxRateSchema = z.object({
  name: stringValidation,
  rate: taxRatePercentValidation
})

export const upsertTaxClassSchema = z.object({
  id: z.string().trim().optional(),
  restaurantId: stringValidation,
  name: stringValidation,
  description: z.string().trim().optional().or(z.literal('')),
  isDefault: z.boolean().default(false),
  includedInPrice: z.boolean().default(false),
  isActive: z.boolean().default(true),
  rates: z
    .array(upsertTaxRateSchema)
    .min(1, 'Add at least one tax rate to this class')
})

export type UpsertTaxClassForm = z.infer<typeof upsertTaxClassSchema>
