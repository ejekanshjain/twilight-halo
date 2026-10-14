import { z } from 'zod'
import { MAX_INITIAL_MENU_ITEMS, MAX_INITIAL_TABLES } from '~/lib/constants'
import {
  countryFieldIssues,
  getCountry,
  isCountryCode,
  TAX_ROUNDINGS
} from '~/lib/country'
import { currencyDigits } from '~/lib/currency'
import {
  GUEST_CONTACT_REQUIRED_MESSAGE,
  GUEST_FIELD_MODES,
  hasRequiredGuestContact
} from '~/lib/guest-details'
import { isAtScale, ROUNDING_MODES } from '~/lib/money'
import { THEME_COLOR_KEYS } from '~/lib/theme'
import {
  addressFieldsValidation,
  countryCodeValidation,
  emailValidation,
  gstinValidation,
  imageUrlValidation,
  isMoneyString,
  moneyStringValidation,
  optionalEmailValidation,
  optionalTextValidation,
  panValidation,
  phoneValidation,
  slugValidation,
  stringValidation,
  themePromptValidation,
  timezoneValidation
} from '~/lib/validations'

/**
 * VAT number, TRN, or registration number. Format is a country rule checked
 * by `countryFieldIssues`; this only bounds and normalises.
 */
export const taxNumberValidation = z
  .string()
  .trim()
  .toUpperCase()
  .max(50)
  .optional()
  .or(z.literal(''))

const taxRoundingValidation = z.enum(TAX_ROUNDINGS)
const roundingModeValidation = z.enum(ROUNDING_MODES)
const guestFieldModeValidation = z.enum(GUEST_FIELD_MODES)

/**
 * Country-dependent field rules (postal code, tax ids) come from the country
 * registry. The currency is derived from the country on the server, so it is
 * not part of the input.
 */
export const createRestaurantSchema = z
  .object({
    name: stringValidation,
    slug: slugValidation,
    phone: phoneValidation,
    email: emailValidation,
    addressLine1: addressFieldsValidation.addressLine1,
    addressLine2: addressFieldsValidation.addressLine2,
    city: addressFieldsValidation.city,
    state: addressFieldsValidation.state,
    postalCode: addressFieldsValidation.postalCode,
    country: countryCodeValidation,
    timezone: timezoneValidation,
    gstin: gstinValidation,
    pan: panValidation,
    taxNumber: taxNumberValidation,
    billingEmail: optionalEmailValidation
  })
  .superRefine((data, ctx) => {
    // The enum check above already reported an unknown country.
    if (!isCountryCode(data.country)) return
    for (const issue of countryFieldIssues(data.country, data)) {
      ctx.addIssue({
        code: 'custom',
        path: issue.path,
        message: issue.message
      })
    }
  })

export const updateRestaurantSettingsSchema = z
  .object({
    id: stringValidation,
    name: stringValidation,
    slug: slugValidation,
    phone: phoneValidation,
    email: emailValidation,
    addressLine1: addressFieldsValidation.addressLine1,
    addressLine2: addressFieldsValidation.addressLine2,
    city: addressFieldsValidation.city,
    state: addressFieldsValidation.state,
    postalCode: addressFieldsValidation.postalCode,
    timezone: timezoneValidation,
    gstin: gstinValidation,
    pan: panValidation,
    taxNumber: taxNumberValidation,
    taxRounding: taxRoundingValidation,
    roundingMode: roundingModeValidation,
    billingEmail: optionalEmailValidation,
    logoUrl: imageUrlValidation,
    enableOrdering: z.boolean(),
    enablePayment: z.boolean(),
    guestPhoneMode: guestFieldModeValidation,
    guestEmailMode: guestFieldModeValidation,
    confirmSlugChange: z.boolean().optional()
  })
  .refine(hasRequiredGuestContact, {
    path: ['guestPhoneMode'],
    message: GUEST_CONTACT_REQUIRED_MESSAGE
  })

export const deleteRestaurantSchema = z.object({
  restaurantId: stringValidation,
  confirmation: z.literal('DELETE', {
    error: 'Type DELETE to confirm.'
  })
})

export const menuItemSchema = z.object({
  name: stringValidation,
  type: z.enum(['veg', 'non_veg', 'egg', 'vegan']),
  category: z.object({
    name: stringValidation,
    description: optionalTextValidation
  }),
  description: optionalTextValidation,
  price: moneyStringValidation
})

export const createRestaurantWithMenuSchema = createRestaurantSchema
  .safeExtend({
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
  })
  .superRefine((data, ctx) => {
    // Initial prices must fit the currency the country implies.
    if (!isCountryCode(data.country)) return
    const code = getCountry(data.country).currencyCode
    const digits = currencyDigits(code)
    data.menuItems?.forEach((item, index) => {
      // The field check reports malformed text; only the scale is checked here.
      if (!isMoneyString(item.price) || isAtScale(item.price, digits)) return
      ctx.addIssue({
        code: 'custom',
        path: ['menuItems', index, 'price'],
        message:
          digits === 0
            ? `Prices in ${code} have no decimal places`
            : `Prices in ${code} use up to ${digits} decimal places`
      })
    })
  })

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
  prompt: themePromptValidation
})
