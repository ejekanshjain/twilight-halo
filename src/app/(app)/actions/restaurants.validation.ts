import { z } from 'zod'
import {
  emailValidation,
  phoneValidation,
  stringValidation
} from '~/lib/validations'

export const upsertRestaurantSchema = z.object({
  id: z.string().trim().optional(),
  name: stringValidation,
  slug: stringValidation.regex(
    /^[a-z0-9-]+$/,
    'Slug can only contain lowercase letters, numbers, and hyphens'
  ),
  phone: phoneValidation.optional(),
  email: emailValidation.optional(),
  addressLine1: stringValidation,
  addressLine2: z.string().trim().optional().or(z.literal('')),
  city: stringValidation,
  state: z.string().trim().optional().or(z.literal('')),
  postalCode: stringValidation.regex(
    /^[0-9]{6}$/,
    'Must be a valid 6-digit postal code'
  ),
  country: stringValidation,
  currencyCode: z
    .string()
    .length(3, 'Must be a 3-letter currency code (e.g. USD, INR)'),
  timezone: stringValidation,
  gstin: z.string().trim().optional().or(z.literal('')),
  pan: z.string().trim().optional().or(z.literal(''))
})

export const menuItemSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  type: z.enum(['veg', 'non_veg', 'egg', 'vegan']),
  category: z.object({
    name: z.string().min(1, 'Category name is required'),
    description: z.string().optional()
  }),
  description: z.string().optional(),
  price: z.number().min(0, 'Price must be positive')
})

export const upsertRestaurantWithMenuSchema = upsertRestaurantSchema.extend({
  menuItems: z.array(menuItemSchema).optional(),
  numberOfTables: z
    .number()
    .int()
    .min(1, 'At least 1 table is required')
    .default(10)
})

export type UpsertRestaurantForm = z.infer<typeof upsertRestaurantSchema>
export type MenuItemForm = z.infer<typeof menuItemSchema>
export type UpsertRestaurantWithMenuForm = z.infer<
  typeof upsertRestaurantWithMenuSchema
>
