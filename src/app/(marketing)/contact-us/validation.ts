import { z } from 'zod'
import {
  emailValidation,
  phoneValidation,
  stringValidation
} from '~/lib/validations'

/**
 * Contact form input schema
 * Validates email, name, phone, subject, and message fields
 */
export const contactFormSchema = z.object({
  name: stringValidation,
  email: emailValidation,
  phone: phoneValidation.optional(),
  subject: stringValidation,
  message: z
    .string()
    .min(10, { message: 'Message must be at least 10 characters' })
    .max(5000)
})
