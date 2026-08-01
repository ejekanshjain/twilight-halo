import z from 'zod'
import {
  MAX_MONEY_AMOUNT,
  MAX_PAYMENT_BACKDATE_DAYS,
  MAX_PAYMENT_FUTURE_DAYS,
  MAX_TAX_RATE_PERCENT
} from '~/lib/constants'
import {
  MAX_DASHBOARD_RANGE_DAYS,
  MAX_DASHBOARD_RANGE_MS
} from '~/lib/dashboard-metrics'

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
