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
