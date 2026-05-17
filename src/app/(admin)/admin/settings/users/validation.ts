import { z } from 'zod'
import {
  emailValidation,
  phoneValidation,
  stringValidation
} from '~/lib/validations'

/** The roles assignable to a platform user. */
export const userRoles = ['superadmin', 'admin', 'user'] as const

export type UserRole = (typeof userRoles)[number]

/**
 * Base schema for admin user management forms.
 *
 * These forms are only reachable by superadmins, who may assign any of the
 * three roles — including promoting users to `superadmin` or demoting them.
 */
export const baseUserFormSchema = z.object({
  name: stringValidation,
  email: emailValidation,
  role: z.enum(userRoles),
  phone: phoneValidation.optional()
})

/** Schema for creating a new user (no id field yet). */
export const createUserSchema = baseUserFormSchema

/** Schema for updating an existing user (includes id). */
export const updateUserSchema = baseUserFormSchema.extend({
  id: stringValidation
})
