import { z } from 'zod'
import { CHARGE_APPLIES, CHARGE_TYPES } from '~/lib/charges-domain'
import {
  chargePercentValidation,
  moneyStringValidation,
  optionalIdValidation,
  optionalStringValidation,
  optionalTextValidation,
  sortOrderValidation,
  stringValidation
} from '~/lib/validations'

/**
 * Create or update a charge in the restaurant's registry.
 *
 * `value` is a percentage for `percentage` and an amount for `flat`. Zod checks
 * the shape of each; the action checks a flat amount against the currency
 * scale once it knows the currency.
 */
export const upsertChargeSchema = z
  .object({
    id: optionalStringValidation,
    restaurantId: stringValidation,
    name: stringValidation,
    description: optionalTextValidation,
    type: z.enum(CHARGE_TYPES),
    value: z.string().trim().max(32),
    apply: z.enum(CHARGE_APPLIES).default('before_tax'),
    taxClassId: optionalIdValidation,
    autoApplyQr: z.boolean().default(false),
    autoApplyStaff: z.boolean().default(false),
    isActive: z.boolean().default(true),
    sortOrder: sortOrderValidation
  })
  .superRefine((data, ctx) => {
    const schema =
      data.type === 'percentage'
        ? chargePercentValidation
        : moneyStringValidation
    const result = schema.safeParse(data.value)
    if (result.success) return
    for (const issue of result.error.issues) {
      ctx.addIssue({ code: 'custom', path: ['value'], message: issue.message })
    }
  })

export type UpsertChargeForm = z.input<typeof upsertChargeSchema>
