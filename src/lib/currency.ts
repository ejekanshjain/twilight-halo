import { AppError, AppErrorCode } from './errors'

/**
 * Currencies a restaurant can bill in.
 *
 * `digits` is the ISO 4217 minor unit and drives every rounding decision. It
 * lives here rather than in `Intl`, whose data changes between ICU versions.
 * `locale` is a Latin-digit BCP 47 tag used only for formatting; never use an
 * `ar-*` tag, which prints Arabic-Indic digits. `symbol` replaces the ISO code
 * when `Intl` has no narrow symbol for the currency.
 *
 * Add a currency by appending one row and one line to `tests/lib/currency.test.ts`.
 */
export type CurrencyDigits = 0 | 2 | 3

export type CurrencyInfo = {
  code: string
  digits: CurrencyDigits
  symbol: string
  locale: string
  name: string
}

export const CURRENCIES = [
  {
    code: 'INR',
    digits: 2,
    symbol: '₹',
    locale: 'en-IN',
    name: 'Indian rupee'
  },
  { code: 'USD', digits: 2, symbol: '$', locale: 'en-US', name: 'US dollar' },
  {
    code: 'GBP',
    digits: 2,
    symbol: '£',
    locale: 'en-GB',
    name: 'British pound'
  },
  { code: 'EUR', digits: 2, symbol: '€', locale: 'en-IE', name: 'Euro' },
  {
    code: 'AED',
    digits: 2,
    symbol: 'AED',
    locale: 'en-AE',
    name: 'UAE dirham'
  },
  {
    code: 'KWD',
    digits: 3,
    symbol: 'KD',
    locale: 'en-KW',
    name: 'Kuwaiti dinar'
  },
  { code: 'JPY', digits: 0, symbol: '¥', locale: 'en', name: 'Japanese yen' }
] as const satisfies readonly CurrencyInfo[]

export type CurrencyCode = (typeof CURRENCIES)[number]['code']

/** Registry codes in registry order, for `z.enum` and pickers. */
export const CURRENCY_CODES = CURRENCIES.map(
  currency => currency.code
) as readonly CurrencyCode[]

const byCode = new Map<string, CurrencyInfo>(
  CURRENCIES.map(currency => [currency.code, currency])
)

export function isCurrencyCode(value: string): value is CurrencyCode {
  return byCode.has(value)
}

/** Registry entry for a code. Throws for anything outside the registry. */
export function getCurrency(code: string): CurrencyInfo {
  const currency = byCode.get(code)
  if (!currency) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      `Currency ${code} is not supported.`
    )
  }
  return currency
}

export function currencyDigits(code: string): CurrencyDigits {
  return getCurrency(code).digits
}

export function currencySymbol(code: string): string {
  return getCurrency(code).symbol
}

/** `step` attribute for a money input: `1`, `0.01`, or `0.001`. */
export function moneyInputStep(code: string): string {
  const digits = currencyDigits(code)
  return digits === 0 ? '1' : `0.${'0'.repeat(digits - 1)}1`
}
