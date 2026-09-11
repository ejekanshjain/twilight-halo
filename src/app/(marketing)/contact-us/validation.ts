import { z } from 'zod'
import { MAX_MESSAGE_LENGTH } from '~/lib/constants'
import {
  emailValidation,
  phoneValidation,
  stringValidation
} from '~/lib/validations'

export const contactFormSchema = z.object({
  name: stringValidation,
  email: emailValidation,
  phone: phoneValidation.or(z.literal('')).optional(),
  subject: stringValidation,
  message: z
    .string()
    .trim()
    .min(10, { message: 'Message must be at least 10 characters' })
    .max(MAX_MESSAGE_LENGTH)
})
