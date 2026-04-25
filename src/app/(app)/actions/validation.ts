import { z } from 'zod'
import { stringValidation } from '~/lib/validations'

/**
 * Schema for creating or updating a menu category.
 */
export const upsertCategorySchema = z.object({
  id: z.string().trim().optional(),
  restaurantId: stringValidation,
  name: stringValidation,
  description: z.string().trim().optional().or(z.literal('')),
  imageUrl: z
    .string()
    .trim()
    .url('Must be a valid URL')
    .optional()
    .or(z.literal('')),
  sortOrder: z.number().int().default(0)
})

/**
 * Schema for creating or updating a menu item.
 */
export const upsertMenuItemSchema = z.object({
  id: z.string().trim().optional(),
  restaurantId: stringValidation,
  name: stringValidation,
  status: z.enum(['draft', 'active', 'archived']).default('draft'),
  type: z.enum(['veg', 'non_veg', 'egg', 'vegan']),
  categoryId: z.string().trim().optional().or(z.literal('')),
  description: z.string().trim().optional().or(z.literal('')),
  price: z.number().min(0, 'Price must be 0 or greater'),
  compareAtPrice: z
    .number()
    .min(0, 'Compare at price must be 0 or greater')
    .optional(),
  isAvailable: z.boolean().default(true),
  isFeatured: z.boolean().default(false),
  sortOrder: z.number().int().default(0),
  isTaxable: z.boolean().default(true),
  taxClassId: z.string().trim().optional().or(z.literal(''))
})

export type UpsertCategoryForm = z.infer<typeof upsertCategorySchema>
export type UpsertMenuItemForm = z.infer<typeof upsertMenuItemSchema>

/**
 * Schema for creating or updating a restaurant table.
 */
export const upsertTableSchema = z.object({
  id: z.string().trim().optional(),
  restaurantId: stringValidation,
  name: stringValidation,
  capacity: z.number().int().min(1, 'Capacity must be at least 1').default(4),
  slug: z.string().trim().optional(),
  isActive: z.boolean().default(true)
})

export type UpsertTableForm = z.infer<typeof upsertTableSchema>

/**
 * Schema for creating or updating a restaurant payment gateway.
 *
 * - `configSecret` is required on create.
 * - On update, leaving `configSecret` empty keeps the existing secret.
 */
export const upsertPaymentGatewaySchema = z
  .object({
    id: z.string().trim().optional(),
    restaurantId: stringValidation,
    name: stringValidation,
    integration: z.enum(['Test', 'Razorpay', 'Stripe']),
    configId: stringValidation,
    configSecret: z.string().trim().optional().or(z.literal(''))
  })
  .superRefine((val, ctx) => {
    if (
      !val.id &&
      (!val.configSecret || val.configSecret.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Secret is required when creating a new gateway.',
        path: ['configSecret']
      })
    }
  })

export type UpsertPaymentGatewayForm = z.infer<
  typeof upsertPaymentGatewaySchema
>
