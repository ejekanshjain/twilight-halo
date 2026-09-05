import { z } from 'zod'
import { MAX_ADD_ONS_PER_GROUP } from '~/lib/constants'
import {
  moneyStringValidation,
  optionalStringValidation,
  sortOrderValidation,
  stringValidation
} from '~/lib/validations'

const selectionCountValidation = z
  .number()
  .int()
  .min(0)
  .max(MAX_ADD_ONS_PER_GROUP)

export const addOnOptionSchema = z.object({
  id: optionalStringValidation,
  name: stringValidation,
  /** Decimal text; the action checks the scale against the restaurant currency. */
  price: moneyStringValidation,
  isAvailable: z.boolean().default(true)
})

/**
 * One add-on group with every option it offers. Options carry their id when
 * they already exist so carts and past orders keep pointing at the same row.
 */
export const upsertAddOnGroupSchema = z
  .object({
    id: optionalStringValidation,
    restaurantId: stringValidation,
    menuItemId: stringValidation,
    name: stringValidation,
    isRequired: z.boolean().default(false),
    minSelections: selectionCountValidation.default(0),
    maxSelections: selectionCountValidation.min(1).nullable().default(null),
    sortOrder: sortOrderValidation,
    addOns: z
      .array(addOnOptionSchema)
      .min(1, 'Add at least one option to this group')
      .max(
        MAX_ADD_ONS_PER_GROUP,
        `A group can have up to ${MAX_ADD_ONS_PER_GROUP} options`
      )
  })
  .refine(
    data =>
      data.maxSelections === null || data.maxSelections >= data.minSelections,
    {
      message: 'Maximum selections cannot be lower than minimum selections',
      path: ['maxSelections']
    }
  )
  .refine(data => data.minSelections <= data.addOns.length, {
    message: 'Minimum selections cannot exceed the number of options',
    path: ['minSelections']
  })

export type UpsertAddOnGroupForm = z.infer<typeof upsertAddOnGroupSchema>

export const deleteAddOnGroupSchema = z.object({
  restaurantId: stringValidation,
  groupId: stringValidation
})

export const menuItemAddOnGroupsSchema = z.object({
  restaurantId: stringValidation,
  menuItemId: stringValidation
})
