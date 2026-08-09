import z from 'zod'
import {
  MAX_ADDRESS_LINE_LENGTH,
  MAX_CITY_LENGTH,
  MAX_COUNTRY_LENGTH,
  MAX_DASHBOARD_RANGE_DAYS,
  MAX_DASHBOARD_RANGE_MS,
  MAX_DESCRIPTION_LENGTH,
  MAX_GSTIN_LENGTH,
  MAX_IMAGE_URL_LENGTH,
  MAX_MONEY_AMOUNT,
  MAX_PAN_LENGTH,
  MAX_PAYMENT_BACKDATE_DAYS,
  MAX_PAYMENT_FUTURE_DAYS,
  MAX_POSTAL_CODE_LENGTH,
  MAX_SLUG_LENGTH,
  MAX_SORT_ORDER,
  MAX_STATE_LENGTH,
  MAX_TABLE_CAPACITY,
  MAX_TAX_RATE_PERCENT,
  MIN_SORT_ORDER
} from '~/lib/constants'

/**
 * Phone number validation schema
 * Accepts international phone formats with common separators
 * - Length: 10-20 characters
 * - Allowed characters: digits, +, -, (), ., and spaces
 * - Examples: +1 (555) 123-4567, +91-9876543210, 555.123.4567
 */
export const phoneValidation = z
  .string()
  .trim()
  .min(10)
  .max(20)
  .regex(/^[\d+\-().\s]+$/)

/**
 * Email validation schema
 * Accepts standard email formats
 */
export const emailValidation = z.email().trim().toLowerCase()

/**
 * String validation schema
 * Accepts non-empty strings with a maximum length of 255 characters
 */
export const stringValidation = z.string().trim().min(1).max(255)

/**
 * Optional free-text field (descriptions, notes). Empty string is allowed.
 */
export const optionalTextValidation = z
  .string()
  .trim()
  .max(MAX_DESCRIPTION_LENGTH)
  .optional()
  .or(z.literal(''))

/**
 * Image URL, R2 object key, or base64 data URL stored on a resource.
 */
export const imageUrlValidation = z
  .string()
  .trim()
  .max(MAX_IMAGE_URL_LENGTH)
  .optional()
  .or(z.literal(''))

/**
 * URL slug: lowercase letters, numbers, and single hyphens between segments.
 * Rejects empty strings, path segments, and query characters.
 */
export const slugValidation = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, 'Slug is required')
  .max(MAX_SLUG_LENGTH)
  .regex(
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug can only contain lowercase letters, numbers, and hyphens'
  )

/**
 * Optional table slug. Empty means derive from the table name on the server.
 */
export const optionalSlugValidation = z
  .string()
  .trim()
  .toLowerCase()
  .max(MAX_SLUG_LENGTH)
  .regex(
    /^$|^[a-z0-9]+(?:-[a-z0-9]+)*$/,
    'Slug can only contain lowercase letters, numbers, and hyphens'
  )
  .optional()

/**
 * Build a URL slug from a display name.
 * Returns empty string when nothing remains (emoji-only or punctuation-only names).
 */
export function slugifyName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, MAX_SLUG_LENGTH)
}

/**
 * Display order for menu categories, items, and similar lists.
 * Negative values pin a row in front of the rest.
 */
export const sortOrderValidation = z
  .number()
  .int()
  .min(MIN_SORT_ORDER)
  .max(MAX_SORT_ORDER)
  .default(0)

/**
 * Seats at a restaurant table.
 */
export const tableCapacityValidation = z
  .number()
  .int()
  .min(1, 'Capacity must be at least 1')
  .max(MAX_TABLE_CAPACITY, `Capacity cannot exceed ${MAX_TABLE_CAPACITY}`)
  .default(4)

/**
 * Optional GSTIN. Format is checked by country rules on the restaurant schema.
 */
export const gstinValidation = z
  .string()
  .trim()
  .toUpperCase()
  .max(MAX_GSTIN_LENGTH)
  .optional()
  .or(z.literal(''))

/**
 * Optional PAN. Format is checked by country rules on the restaurant schema.
 */
export const panValidation = z
  .string()
  .trim()
  .toUpperCase()
  .max(MAX_PAN_LENGTH)
  .optional()
  .or(z.literal(''))

/**
 * Postal / street address fields shared by restaurant create and settings.
 * Lengths match the restaurant and invoice snapshot columns.
 */
export const addressFieldsValidation = {
  addressLine1: z
    .string()
    .trim()
    .min(1, 'Address is required')
    .max(MAX_ADDRESS_LINE_LENGTH),
  addressLine2: z
    .string()
    .trim()
    .max(MAX_ADDRESS_LINE_LENGTH)
    .optional()
    .or(z.literal('')),
  city: z.string().trim().min(1, 'City is required').max(MAX_CITY_LENGTH),
  state: z.string().trim().max(MAX_STATE_LENGTH).optional().or(z.literal('')),
  postalCode: z
    .string()
    .trim()
    .min(1, 'Postal code is required')
    .max(MAX_POSTAL_CODE_LENGTH),
  country: z
    .string()
    .trim()
    .min(1, 'Country is required')
    .max(MAX_COUNTRY_LENGTH)
} as const

/**
 * Standalone address schema for forms that take the full address as one object.
 * Restaurant create/settings compose the individual fields so country can stay
 * as a constrained enum.
 */
export const addressSchema = z.object(addressFieldsValidation)

/**
 * IANA time zone identifier, for example `Asia/Kolkata`.
 *
 * Validated against the runtime's zone database rather than a regex, because
 * the stored value drives date bucketing in SQL. An unknown zone would silently
 * fall back to UTC and misreport every daily total.
 */
export const timezoneValidation = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(value => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: value })
      return true
    } catch {
      return false
    }
  }, 'Must be a valid time zone, for example Asia/Kolkata')

/**
 * Attach ordered + max-span checks to any schema that includes `from` and `to`.
 * Caps dashboard queries at 366 days so bucket generation cannot OOM the process.
 */
export function withDashboardDateRange<
  T extends z.ZodType<{ from: Date; to: Date }>
>(schema: T) {
  return schema
    .refine(data => data.from.getTime() <= data.to.getTime(), {
      message: 'Start date must be on or before end date',
      path: ['from']
    })
    .refine(
      data => data.to.getTime() - data.from.getTime() <= MAX_DASHBOARD_RANGE_MS,
      {
        message: `Date range cannot exceed ${MAX_DASHBOARD_RANGE_DAYS} days`,
        path: ['to']
      }
    )
}

/**
 * Tax rate as a percentage. Fits decimal(10,4) and rejects overflow and common typos.
 */
export const taxRatePercentValidation = z
  .number()
  .min(0, 'Rate must be 0 or greater')
  .max(MAX_TAX_RATE_PERCENT, `Rate cannot exceed ${MAX_TAX_RATE_PERCENT}%`)

/**
 * Money amount matching decimal(18,8) columns (prices, payment amounts).
 * Rejects values that would serialise as scientific notation and fail at insert.
 */
export const moneyAmountValidation = z
  .number()
  .min(0, 'Must be 0 or greater')
  .max(
    MAX_MONEY_AMOUNT,
    `Must be at most ${MAX_MONEY_AMOUNT.toLocaleString('en-US')}`
  )

const MS_PER_DAY = 24 * 60 * 60 * 1000

/**
 * Optional payment received-at instant.
 * Bounds relative to parse time so late GST filings stay correct and
 * year-end forward-dating cannot move totals into a future period.
 */
export const paymentReceivedAtValidation = z.coerce
  .date()
  .optional()
  .superRefine((value, ctx) => {
    if (value === undefined) return

    const time = value.getTime()
    if (!Number.isFinite(time)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Enter a valid payment date'
      })
      return
    }

    const now = Date.now()
    const earliest = now - MAX_PAYMENT_BACKDATE_DAYS * MS_PER_DAY
    const latest = now + MAX_PAYMENT_FUTURE_DAYS * MS_PER_DAY

    if (time < earliest) {
      ctx.addIssue({
        code: 'custom',
        message: `Payment date cannot be more than ${MAX_PAYMENT_BACKDATE_DAYS} days in the past`
      })
    } else if (time > latest) {
      ctx.addIssue({
        code: 'custom',
        message: `Payment date cannot be more than ${MAX_PAYMENT_FUTURE_DAYS} days in the future`
      })
    }
  })
