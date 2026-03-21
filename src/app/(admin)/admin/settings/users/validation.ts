import { z } from 'zod'
import {
  emailValidation,
  phoneValidation,
  stringValidation
} from '~/lib/validations'

/**
 * Base schema for admin user management forms.
 * Restricts role to just "admin" and "user" as requested.
 */
export const baseUserFormSchema = z.object({
  name: stringValidation,
  email: emailValidation,
  role: z.enum(['admin', 'user']),
  phone: phoneValidation.optional()
})

/** Schema for creating a new user (no id field yet). */
export const createUserSchema = baseUserFormSchema

/** Schema for updating an existing user (includes id). */
export const updateUserSchema = baseUserFormSchema.extend({
  id: z.string()
})
