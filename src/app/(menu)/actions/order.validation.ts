import { z } from 'zod'
import {
  emailValidation,
  phoneValidation,
  stringValidation
} from '~/lib/validations'

export const checkoutSchema = z.object({
  restaurantId: stringValidation,
  tableId: stringValidation,
  customerName: stringValidation,
  customerPhone: phoneValidation,
  customerEmail: emailValidation.or(z.literal('')).optional(),
  customerNotes: z
    .string()
    .trim()
    .max(500, 'Notes cannot exceed 500 characters')
    .optional()
})

export type CheckoutInput = z.infer<typeof checkoutSchema>
