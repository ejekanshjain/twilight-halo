import { format, parseISO } from 'date-fns'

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

/** Short axis/tooltip label for a `yyyy-MM-dd` bucket key. */
export function formatDateLabel(date: string): string {
  try {
    return format(parseISO(date), 'MMM d')
  } catch {
    return date
  }
}
