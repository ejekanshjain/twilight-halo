import { z } from 'zod'
import { stringValidation } from '~/lib/validations'

export const checkoutSchema = z.object({
  restaurantId: stringValidation,
  tableId: stringValidation,
  customerName: z.string().min(2, 'Name must be at least 2 characters').max(100),
  customerPhone: z
    .string()
    .min(10, 'Phone must be at least 10 digits')
    .max(15, 'Phone cannot exceed 15 digits'),
  customerEmail: z.string().email('Invalid email address').optional().or(z.literal('')),
  customerNotes: z.string().max(500, 'Notes cannot exceed 500 characters').optional()
})

export type CheckoutInput = z.infer<typeof checkoutSchema>
