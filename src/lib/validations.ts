import z from 'zod'
import {
  MAX_ADDRESS_LINE_LENGTH,
  MAX_CHARGE_PERCENT,
  MAX_CHECKOUT_NOTES_LENGTH,
  MAX_CITY_LENGTH,
  MAX_COMMENT_LENGTH,
  MAX_CURRENCY_FRACTION_DIGITS,
  MAX_CUSTOMER_TAX_NUMBER_LENGTH,
  MAX_DASHBOARD_RANGE_DAYS,
  MAX_DASHBOARD_RANGE_MS,
  MAX_DESCRIPTION_LENGTH,
  MAX_GSTIN_LENGTH,
  MAX_IMAGE_URL_LENGTH,
  MAX_MESSAGE_LENGTH,
  MAX_MONEY_AMOUNT,
  MAX_PAN_LENGTH,
  MAX_PAYMENT_BACKDATE_DAYS,
  MAX_PAYMENT_FUTURE_DAYS,
  MAX_PAYMENT_REFERENCE_LENGTH,
  MAX_POSTAL_CODE_LENGTH,
  MAX_RATING,
  MAX_SHORT_NOTES_LENGTH,
  MAX_SLUG_LENGTH,
  MAX_SORT_ORDER,
  MAX_STATE_LENGTH,
  MAX_TABLE_CAPACITY,
  MAX_TAX_RATE_PERCENT,
  MAX_THEME_PROMPT_LENGTH,
  MIN_RATING,
  MIN_SORT_ORDER
} from '~/lib/constants'
import { COUNTRY_CODES } from '~/lib/country'
import { getCurrency } from '~/lib/currency'
import { AppError, AppErrorCode } from '~/lib/errors'
import { isStoredImageValue } from '~/lib/image-url'
import { isAtScale, money } from '~/lib/money'

/** ISO 3166-1 alpha-2 code from the country registry. */
export const countryCodeValidation = z.enum(COUNTRY_CODES)

/**
 * Phone number validation schema
 * Accepts international phone formats with common separators
 * - 7 to 15 digits once separators are removed (E.164 maximum)
 * - Allowed characters: digits, +, -, (), ., and spaces
 * - Examples: +1 (555) 123-4567, +91-9876543210, 555.123.4567, 22345678
 */
export const phoneValidation = z
  .string()
  .trim()
  .max(20)
  .regex(/^[\d+\-().\s]+$/, 'Enter a valid phone number')
  .refine(value => {
    const digits = value.replace(/\D/g, '').length
    return digits >= 7 && digits <= 15
  }, 'Enter a phone number with 7 to 15 digits')

/**
 * Optional phone: valid number, empty string, or omitted.
 * Use when a form field may be left blank.
 */
export const optionalPhoneValidation = phoneValidation
  .or(z.literal(''))
  .optional()

/**
 * Email validation schema
 * Accepts standard email formats
 */
export const emailValidation = z.email().trim().toLowerCase()

/**
 * Optional email: valid address, empty string, or omitted.
 * Use when a form field may be left blank.
 */
export const optionalEmailValidation = emailValidation
  .or(z.literal(''))
  .optional()

/**
 * Optional nullable email for API/invoice payloads that store null.
 */
export const optionalNullableEmailValidation = z
  .union([emailValidation, z.literal('')])
  .optional()
  .nullable()

/**
 * Optional phone without the full phoneValidation min length.
 * Use when the number may be blank; use phoneValidation when required.
 */
export const optionalPhoneFieldValidation = z.string().trim().max(20).optional()

/**
 * Optional nullable phone for invoice/order snapshots.
 */
export const optionalNullablePhoneFieldValidation = z
  .string()
  .trim()
  .max(20)
  .optional()
  .nullable()

/**
 * String validation schema
 * Accepts non-empty strings with a maximum length of 255 characters
 */
export const stringValidation = z.string().trim().min(1).max(255)

/**
 * Optional short string (max 255). Empty string is allowed after trim.
 */
export const optionalStringValidation = z.string().trim().max(255).optional()

/**
 * Optional foreign-key id that may be cleared as an empty string.
 */
export const optionalIdValidation = z
  .string()
  .trim()
  .optional()
  .or(z.literal(''))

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
 * Required free-text body for support tickets and similar messages.
 */
export const requiredMessageValidation = z
  .string()
  .trim()
  .min(1, 'Message is required')
  .max(MAX_MESSAGE_LENGTH)

/**
 * Required feedback comment.
 */
export const requiredCommentValidation = z
  .string()
  .trim()
  .min(1, 'Feedback is required')
  .max(MAX_COMMENT_LENGTH)

/**
 * Optional review comment.
 */
export const optionalCommentValidation = z
  .string()
  .trim()
  .max(
    MAX_COMMENT_LENGTH,
    `Comment cannot exceed ${MAX_COMMENT_LENGTH.toLocaleString('en-US')} characters`
  )
  .optional()

/**
 * Optional staff/customer notes (orders, payments).
 */
export const optionalNotesValidation = z
  .string()
  .trim()
  .max(MAX_SHORT_NOTES_LENGTH)
  .optional()

/**
 * Optional nullable notes for invoice snapshots.
 */
export const optionalNullableNotesValidation = z
  .string()
  .trim()
  .max(MAX_SHORT_NOTES_LENGTH)
  .optional()
  .nullable()

/**
 * Guest checkout notes (shorter ceiling than staff notes).
 */
export const optionalCheckoutNotesValidation = z
  .string()
  .trim()
  .max(
    MAX_CHECKOUT_NOTES_LENGTH,
    `Notes cannot exceed ${MAX_CHECKOUT_NOTES_LENGTH} characters`
  )
  .optional()

/**
 * Required reason for void/refund actions.
 */
export const requiredReasonValidation = z
  .string()
  .trim()
  .min(1)
  .max(MAX_SHORT_NOTES_LENGTH)

/**
 * Optional payment reference or similar short external id.
 */
export const optionalReferenceValidation = z
  .string()
  .trim()
  .max(MAX_PAYMENT_REFERENCE_LENGTH)
  .optional()
  .nullable()

/**
 * Optional customer tax number on invoice snapshots.
 */
export const optionalNullableTaxNumberValidation = z
  .string()
  .trim()
  .max(MAX_CUSTOMER_TAX_NUMBER_LENGTH)
  .optional()
  .nullable()

/**
 * Star rating 1–5 (feedback forms that send numbers).
 */
export const ratingValidation = z.number().int().min(MIN_RATING).max(MAX_RATING)

/**
 * Star rating 1–5 with coerce (public review forms that may send strings).
 */
export const ratingCoerceValidation = z.coerce
  .number()
  .int()
  .min(MIN_RATING)
  .max(MAX_RATING)

/**
 * Short free-text prompt (AI theme generator).
 */
export const themePromptValidation = z
  .string()
  .trim()
  .min(3, 'Please describe your desired theme')
  .max(
    MAX_THEME_PROMPT_LENGTH,
    `Prompt must be under ${MAX_THEME_PROMPT_LENGTH} characters`
  )

const IMAGE_VALUE_MESSAGE =
  'Upload an image file. External URLs are not stored.'

/**
 * R2 object key or `data:image/*;base64,...` URL. Empty after trim is
 * allowed so optional slots and clears still parse; the action drops blanks.
 */
export const imageUrlStringValidation = z
  .string()
  .trim()
  .max(MAX_IMAGE_URL_LENGTH)
  .refine(value => value === '' || isStoredImageValue(value), {
    message: IMAGE_VALUE_MESSAGE
  })

/**
 * Optional image value stored on a resource. Empty string clears the field.
 */
export const imageUrlValidation = imageUrlStringValidation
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
  /**
   * Format and presence are country rules (`countryFieldIssues`), so this
   * only bounds and normalises. Empty is valid for countries without postal codes.
   */
  postalCode: z.string().trim().toUpperCase().max(MAX_POSTAL_CODE_LENGTH),
  country: countryCodeValidation
} as const

/**
 * Standalone address schema for forms that take the full address as one object.
 * Restaurant create and settings compose the individual fields instead.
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
 * Applies a coarse instant-span cap before the action resolves the authoritative
 * timezone. The action enforces the exact 366-calendar-day limit in that zone.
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
      data =>
        data.to.getTime() - data.from.getTime() <=
        MAX_DASHBOARD_RANGE_MS + 86_400_000,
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
 * Money as decimal text, the way it is stored: digits, an optional point, and
 * at most the ISO maximum of fraction digits. The action then checks the exact
 * scale against the restaurant currency with `assertAtCurrencyScale`, because
 * a Zod schema does not know which currency the amount is in.
 */
export const moneyStringValidation = z
  .string()
  .trim()
  .regex(
    new RegExp(`^\\d{1,10}(\\.\\d{1,${MAX_CURRENCY_FRACTION_DIGITS}})?$`),
    'Enter an amount such as 12.50'
  )
  .refine(
    value => Number(value) <= MAX_MONEY_AMOUNT,
    `Must be at most ${MAX_MONEY_AMOUNT.toLocaleString('en-US')}`
  )

/**
 * A charge percentage as decimal text, such as `12.5`. Text rather than a
 * number so the value reaches the engine without a trip through binary floats.
 */
const CHARGE_PERCENT_PATTERN = /^\d{1,3}(\.\d{1,4})?$/

export const chargePercentValidation = z
  .string()
  .trim()
  .regex(CHARGE_PERCENT_PATTERN, 'Enter a percentage such as 10 or 12.5')
  // Zod runs this even when the pattern failed, and `money` throws on text it
  // cannot parse, so the ceiling only applies to text that matched.
  .refine(
    value =>
      !CHARGE_PERCENT_PATTERN.test(value) ||
      money(value).lte(MAX_CHARGE_PERCENT),
    `Percentage cannot exceed ${MAX_CHARGE_PERCENT}%`
  )

/** Money text that must be above zero (payments, refunds). */
export const positiveMoneyStringValidation = moneyStringValidation.refine(
  value => Number(value) > 0,
  'Amount must be greater than zero'
)

/**
 * True when `value` is money text that `moneyStringValidation` accepts. Call
 * it in an object-level refinement before parsing a field with `money`: Zod 4
 * runs those refinements even when the field check failed, and `money`
 * throws on text it cannot parse.
 */
export function isMoneyString(value: unknown): value is string {
  return moneyStringValidation.safeParse(value).success
}

/**
 * Reject an amount with more decimals than the currency allows. Call it in
 * the action once the restaurant or invoice currency is known.
 */
export function assertAtCurrencyScale(
  value: string,
  currencyCode: string,
  label = 'Amount'
): void {
  const { code, digits } = getCurrency(currencyCode)
  if (isAtScale(value, digits)) return
  throw new AppError(
    AppErrorCode.BAD_REQUEST,
    digits === 0
      ? `${label}s in ${code} have no decimal places.`
      : `${label}s in ${code} use up to ${digits} decimal places.`
  )
}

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
