import { z } from 'zod'
import {
  guestContactIssues,
  type GuestDetailsSettings
} from '~/lib/guest-details'
import {
  optionalCheckoutNotesValidation,
  optionalEmailValidation,
  optionalPhoneValidation,
  stringValidation,
  tableCodeValidation
} from '~/lib/validations'

/**
 * Checkout fields with their formats. Which contact fields are required
 * depends on the restaurant, so the action checks that after loading it.
 */
export const checkoutSchema = z.object({
  restaurantId: stringValidation,
  tableCode: tableCodeValidation,
  customerName: stringValidation,
  customerPhone: optionalPhoneValidation,
  customerEmail: optionalEmailValidation,
  customerNotes: optionalCheckoutNotesValidation
})

export type CheckoutInput = z.infer<typeof checkoutSchema>

/** The checkout form's rules under one restaurant's guest details settings. */
export function checkoutSchemaFor(settings: GuestDetailsSettings) {
  return checkoutSchema.superRefine((input, ctx) => {
    for (const issue of guestContactIssues(settings, input)) {
      ctx.addIssue({
        code: 'custom',
        path: [issue.path],
        message: issue.message
      })
    }
  })
}
