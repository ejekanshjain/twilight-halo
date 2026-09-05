import { z } from 'zod'
import {
  optionalCheckoutNotesValidation,
  optionalEmailValidation,
  phoneValidation,
  stringValidation
} from '~/lib/validations'

export const checkoutSchema = z.object({
  restaurantId: stringValidation,
  tableId: stringValidation,
  customerName: stringValidation,
  customerPhone: phoneValidation,
  customerEmail: optionalEmailValidation,
  customerNotes: optionalCheckoutNotesValidation
})

export type CheckoutInput = z.infer<typeof checkoutSchema>
