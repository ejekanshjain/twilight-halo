import { z } from 'zod'
import {
  emailValidation,
  phoneValidation,
  stringValidation
} from '~/lib/validations'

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
