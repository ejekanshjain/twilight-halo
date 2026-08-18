/**
 * Locale that matches the currency's grouping, not the viewer's browser.
 * INR uses lakh grouping (`1,00,000`); USD uses thousands (`100,000`).
 */
function localeForCurrency(currencyCode: string): string | null {
  switch (currencyCode) {
    case 'INR':
      return 'en-IN'
    case 'USD':
      return 'en-US'
    default:
      return null
  }
}

/**
 * Formats a number as currency with locale-specific formatting
 * Supports INR (Indian Rupee) and USD (US Dollar) with proper symbols and separators
 *
 * @param currencyCode - Currency code ('INR' or 'USD')
 * @param num - Number or numeric string to format
 * @returns Formatted currency string with symbol (e.g., '₹1,234.56' or '$1,234.56')
 *
 * @example
 * formatCurrency('INR', 1234.56) // '₹1,234.56'
 * formatCurrency('USD', 1234.56) // '$1,234.56'
 * formatCurrency('EUR', 1234.56) // '1234.56' (fallback)
 */
export const formatCurrency = (
  currencyCode: string,
  num: number | string,
  precision = 2
) => {
  const numCopy = Number(num)
  const locale = localeForCurrency(currencyCode)

  if (!locale) {
    console.warn(
      `Unsupported currency: ${currencyCode}. Defaulting to fixed format.`
    )
    return numCopy.toFixed(precision)
  }

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currencyCode,
    signDisplay: 'negative'
  }).format(numCopy)
}

/** Compact currency for axis ticks and tight spaces (e.g. ₹1.2L, $1.2K). */
export function formatCurrencyCompact(
  currencyCode: string,
  num: number | string
): string {
  const numCopy = Number(num)
  const locale = localeForCurrency(currencyCode)

  if (!locale) {
    return `${currencyCode} ${numCopy}`
  }

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: currencyCode,
    notation: 'compact',
    maximumFractionDigits: 1
  }).format(numCopy)
}
