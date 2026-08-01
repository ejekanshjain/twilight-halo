import { z } from 'zod'
import { MAX_INITIAL_MENU_ITEMS, MAX_INITIAL_TABLES } from '~/lib/constants'
import { THEME_COLOR_KEYS } from '~/lib/theme'
import {
  emailValidation,
  moneyAmountValidation,
  phoneValidation,
  stringValidation,
  timezoneValidation
} from '~/lib/validations'

export const countrySchema = z.enum(['India', 'USA'])
export const currencyCodeSchema = z.enum(['INR', 'USD'])

export const createRestaurantSchema = z
  .object({
    name: stringValidation,
    slug: stringValidation.regex(
      /^[a-z0-9-]+$/,
      'Slug can only contain lowercase letters, numbers, and hyphens'
    ),
    phone: phoneValidation,
    email: emailValidation,
    addressLine1: stringValidation,
    addressLine2: z.string().trim().optional().or(z.literal('')),
    city: stringValidation,
    state: z.string().trim().optional().or(z.literal('')),
    postalCode: stringValidation,
    country: countrySchema,
    currencyCode: currencyCodeSchema,
    timezone: timezoneValidation,
    gstin: z.string().trim().optional().or(z.literal('')),
    pan: z.string().trim().optional().or(z.literal('')),
    billingEmail: z.email().optional().or(z.literal(''))
  })
  .superRefine((data, ctx) => {
    if (data.country === 'India') {
      if (!/^[0-9]{6}$/.test(data.postalCode)) {
        ctx.addIssue({
          code: 'custom',
          path: ['postalCode'],
          message: 'Must be a valid 6-digit postal code'
        })
      }

      if (!data.gstin?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['gstin'],
          message: 'GSTIN is required for restaurants in India'
        })
      }

      if (!data.pan?.trim()) {
        ctx.addIssue({
          code: 'custom',
          path: ['pan'],
          message: 'PAN is required for restaurants in India'
        })
      }
    }

    if (
      data.country === 'USA' &&
      !/^[0-9]{5}(-[0-9]{4})?$/.test(data.postalCode)
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['postalCode'],
        message: 'Must be a valid 5-digit ZIP code'
      })
    }
  })

export const updateRestaurantSettingsSchema = createRestaurantSchema.safeExtend(
  {
    id: stringValidation,
    logoUrl: z.string().optional(),
    enableOrdering: z.boolean(),
    enablePayment: z.boolean()
  }
)

export const menuItemSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  type: z.enum(['veg', 'non_veg', 'egg', 'vegan']),
  category: z.object({
    name: z.string().min(1, 'Category name is required'),
    description: z.string().optional()
  }),
  description: z.string().optional(),
  price: moneyAmountValidation
})

export const createRestaurantWithMenuSchema = createRestaurantSchema.safeExtend(
  {
    menuItems: z.array(menuItemSchema).max(MAX_INITIAL_MENU_ITEMS).optional(),
    numberOfTables: z
      .number()
      .int()
      .min(1, 'At least 1 table is required')
      .max(
        MAX_INITIAL_TABLES,
        `You can start with at most ${MAX_INITIAL_TABLES} tables. Add the rest from the Tables page.`
      )
      .default(10)
  }
)

export type CreateRestaurantWithMenuForm = z.infer<
  typeof createRestaurantWithMenuSchema
>

export type UpdateRestaurantSettingsForm = z.infer<
  typeof updateRestaurantSettingsSchema
>

const hexColor = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Must be a valid hex color (#rrggbb)')

const themeColorsShape = Object.fromEntries(
  THEME_COLOR_KEYS.map(key => [key, hexColor.optional()])
) as Record<(typeof THEME_COLOR_KEYS)[number], z.ZodOptional<z.ZodString>>

export const themeColorsSchema = z.object(themeColorsShape).partial()

export const updateRestaurantThemeSchema = z.object({
  restaurantId: stringValidation,
  theme: z.object({
    light: themeColorsSchema,
    dark: themeColorsSchema,
    radius: z.number().min(0, 'Radius must be a positive number').optional()
  })
})

export const generateThemeFromPromptSchema = z.object({
  restaurantId: stringValidation,
  prompt: z
    .string()
    .trim()
    .min(3, 'Please describe your desired theme')
    .max(500, 'Prompt must be under 500 characters')
})
