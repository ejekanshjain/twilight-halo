import { getCurrency, type CurrencyInfo } from './currency'

const formatters = new Map<string, Intl.NumberFormat>()

function formatterFor(currency: CurrencyInfo, compact: boolean) {
  const key = `${currency.code}:${compact ? 'compact' : 'full'}`
  let formatter = formatters.get(key)
  if (!formatter) {
    formatter = new Intl.NumberFormat(currency.locale, {
      style: 'currency',
      currency: currency.code,
      currencyDisplay: 'narrowSymbol',
      signDisplay: 'negative',
      ...(compact
        ? {
            notation: 'compact',
            minimumFractionDigits: 0,
            maximumFractionDigits: 1
          }
        : {
            minimumFractionDigits: currency.digits,
            maximumFractionDigits: currency.digits
          })
    })
    formatters.set(key, formatter)
  }
  return formatter
}

/**
 * `Intl` prints the ISO code when it has no narrow symbol (KWD, AED). Swap
 * that part for the registry symbol so `KD 12.345` reads like a price.
 */
function render(currency: CurrencyInfo, compact: boolean, value: number) {
  return formatterFor(currency, compact)
    .formatToParts(value)
    .map(part =>
      part.type === 'currency' && part.value === currency.code
        ? currency.symbol
        : part.value
    )
    .join('')
}

const warned = new Set<string>()

/**
 * Registry lookup that throws in development and test, where an unknown code
 * is a bug to fix, and degrades to a plain string in production.
 */
function resolveCurrency(code: string): CurrencyInfo | null {
  try {
    return getCurrency(code)
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') throw error
    if (!warned.has(code)) {
      warned.add(code)
      console.error(`Currency ${code} is not in the registry.`)
    }
    return null
  }
}

/**
 * Format an amount in its currency: registry symbol, grouping from the
 * registry locale, and exactly the currency's minor digits.
 *
 * @example
 * formatCurrency('INR', '100000') // '₹1,00,000.00'
 * formatCurrency('KWD', '12.345') // 'KD 12.345'
 * formatCurrency('JPY', 1234)     // '¥1,234'
 */
export function formatCurrency(
  currencyCode: string,
  value: number | string
): string {
  const currency = resolveCurrency(currencyCode)
  const amount = Number(value)
  if (!currency) return `${currencyCode} ${amount.toFixed(2)}`
  return render(currency, false, amount)
}

/** Compact currency for axis ticks and tight spaces (e.g. ₹1.2L, $1.2K). */
export function formatCurrencyCompact(
  currencyCode: string,
  value: number | string
): string {
  const currency = resolveCurrency(currencyCode)
  const amount = Number(value)
  if (!currency) return `${currencyCode} ${amount.toFixed(1)}`
  return render(currency, true, amount)
}
