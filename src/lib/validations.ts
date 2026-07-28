import z from 'zod'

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
