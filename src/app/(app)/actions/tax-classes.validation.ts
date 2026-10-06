import { z } from 'zod'
import { MAX_TAX_RATE_PERCENT } from '~/lib/constants'
import { money } from '~/lib/money'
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
    // Decimal, not float: 30.10 + 33.95 + 35.95 is 100.00000000000001 in IEEE-754.
    .refine(
      rates =>
        rates
          .reduce((sum, rate) => sum.add(rate.rate), money(0))
          .lte(MAX_TAX_RATE_PERCENT),
      `The rates in a class cannot add up to more than ${MAX_TAX_RATE_PERCENT}%`
    )
    .refine(rates => {
      const names = rates.map(rate => rate.name.trim().toLowerCase())
      return new Set(names).size === names.length
    }, 'Each tax rate in a class needs a unique name')
})

export type UpsertTaxClassForm = z.infer<typeof upsertTaxClassSchema>
