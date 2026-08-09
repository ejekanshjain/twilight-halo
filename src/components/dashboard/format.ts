import { isDateKey } from '~/lib/timezone'

/** Format a numeric amount as currency (no fractional noise for whole sums). */
export function formatCurrency(amount: number, currency = 'INR'): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2
    }).format(amount)
  } catch {
    return `${currency} ${amount.toFixed(2)}`
  }
}

/** Compact currency for axis ticks / tight spaces (e.g. ₹1.2K). */
export function formatCurrencyCompact(
  amount: number,
  currency = 'INR'
): string {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      notation: 'compact',
      maximumFractionDigits: 1
    }).format(amount)
  } catch {
    return `${currency} ${amount}`
  }
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat().format(value)
}

/**
 * Short axis/tooltip label for a `YYYY-MM-DD` bucket key.
 *
 * Keys are pure calendar days from the restaurant zone, not instants. Format
 * them in UTC so the viewer's process TZ cannot shift "Mar 1" to "Feb 28".
 */
export function formatDateLabel(date: string): string {
  if (!isDateKey(date)) return date

  const [year = 1970, month = 1, day = 1] = date.split('-').map(Number)
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(Date.UTC(year, month - 1, day)))
}
