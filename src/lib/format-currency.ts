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

  switch (currencyCode) {
    case 'INR':
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        signDisplay: 'negative'
      }).format(numCopy)
    case 'USD':
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        signDisplay: 'negative'
      }).format(numCopy)
    default:
      console.warn(
        `Unsupported currency: ${currencyCode}. Defaulting to fixed format.`
      )
      return numCopy.toFixed(precision)
  }
}
