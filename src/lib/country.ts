import type { CurrencyCode } from './currency'
import { AppError, AppErrorCode } from './errors'
import type { RoundingMode } from './money'

/**
 * Countries a restaurant can be created in: every country whose sole official
 * currency is in the currency registry.
 *
 * Each row carries the rules that used to live in `if (country === 'India')`
 * branches: the currency, the postal-code format, the tax ids the country
 * uses, the default timezone, and the tax rounding defaults for the market.
 * Add a country by appending one row and one line to `tests/lib/country.test.ts`.
 */
export type TaxRounding = 'line' | 'invoice'

export type TaxIdKey = 'gstin' | 'pan' | 'taxNumber'

export type TaxIdField = {
  key: TaxIdKey
  label: string
  required: boolean
  pattern: RegExp
  example: string
}

export type PostalCodeRule = {
  label: string
  pattern: RegExp
  example: string
}

export type CountryInfo = {
  /** ISO 3166-1 alpha-2, stored in `restaurants.country`. */
  code: string
  name: string
  currencyCode: CurrencyCode
  /** `null` for countries without postal codes; the field is then not collected. */
  postalCode: PostalCodeRule | null
  taxIds: TaxIdField[]
  defaultTimeZone: string
  taxRounding: TaxRounding
  roundingMode: RoundingMode
}

export const TAX_ROUNDINGS = ['line', 'invoice'] as const

const gstin: TaxIdField = {
  key: 'gstin',
  label: 'GSTIN',
  required: true,
  pattern: /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/,
  example: '22AAAAA0000A1Z5'
}

const pan: TaxIdField = {
  key: 'pan',
  label: 'PAN',
  required: true,
  pattern: /^[A-Z]{5}\d{4}[A-Z]$/,
  example: 'ABCDE1234F'
}

const vatNumber = (example: string): TaxIdField => ({
  key: 'taxNumber',
  label: 'VAT number',
  required: false,
  pattern: /^[A-Z]{2}[A-Z0-9]{2,13}$/,
  example
})

const fourDigits: PostalCodeRule = {
  label: 'Postal code',
  pattern: /^\d{4}$/,
  example: '1010'
}

const fiveDigits: PostalCodeRule = {
  label: 'Postal code',
  pattern: /^\d{5}$/,
  example: '10115'
}

const euro = (
  code: string,
  name: string,
  postalCode: PostalCodeRule,
  defaultTimeZone: string,
  vatExample = `${code}123456789`
): CountryInfo => ({
  code,
  name,
  currencyCode: 'EUR',
  postalCode,
  taxIds: [vatNumber(vatExample)],
  defaultTimeZone,
  taxRounding: 'invoice',
  roundingMode: 'half_up'
})

export const COUNTRIES: readonly CountryInfo[] = [
  {
    code: 'IN',
    name: 'India',
    currencyCode: 'INR',
    postalCode: {
      label: 'PIN code',
      pattern: /^[1-9]\d{5}$/,
      example: '400001'
    },
    taxIds: [gstin, pan],
    defaultTimeZone: 'Asia/Kolkata',
    taxRounding: 'line',
    roundingMode: 'half_up'
  },
  {
    code: 'US',
    name: 'United States',
    currencyCode: 'USD',
    postalCode: {
      label: 'ZIP code',
      pattern: /^\d{5}(-\d{4})?$/,
      example: '10001'
    },
    taxIds: [],
    defaultTimeZone: 'America/New_York',
    taxRounding: 'invoice',
    roundingMode: 'half_up'
  },
  {
    code: 'GB',
    name: 'United Kingdom',
    currencyCode: 'GBP',
    postalCode: {
      label: 'Postcode',
      pattern: /^[A-Z]{1,2}\d[A-Z\d]?\s?\d[A-Z]{2}$/,
      example: 'SW1A 1AA'
    },
    taxIds: [
      {
        key: 'taxNumber',
        label: 'VAT number',
        required: false,
        pattern: /^GB\d{9}(\d{3})?$/,
        example: 'GB123456789'
      }
    ],
    defaultTimeZone: 'Europe/London',
    taxRounding: 'invoice',
    roundingMode: 'half_up'
  },
  {
    code: 'AE',
    name: 'United Arab Emirates',
    currencyCode: 'AED',
    postalCode: null,
    taxIds: [
      {
        key: 'taxNumber',
        label: 'TRN',
        required: false,
        pattern: /^\d{15}$/,
        example: '100123456700003'
      }
    ],
    defaultTimeZone: 'Asia/Dubai',
    taxRounding: 'line',
    roundingMode: 'half_up'
  },
  {
    code: 'KW',
    name: 'Kuwait',
    currencyCode: 'KWD',
    postalCode: { label: 'Postal code', pattern: /^\d{5}$/, example: '13001' },
    taxIds: [],
    defaultTimeZone: 'Asia/Kuwait',
    taxRounding: 'line',
    roundingMode: 'half_up'
  },
  {
    code: 'JP',
    name: 'Japan',
    currencyCode: 'JPY',
    postalCode: {
      label: 'Postal code',
      pattern: /^\d{3}-?\d{4}$/,
      example: '100-0001'
    },
    taxIds: [
      {
        key: 'taxNumber',
        label: 'Invoice registration number',
        required: false,
        pattern: /^T\d{13}$/,
        example: 'T1234567890123'
      }
    ],
    defaultTimeZone: 'Asia/Tokyo',
    taxRounding: 'invoice',
    roundingMode: 'down'
  },
  euro('AT', 'Austria', fourDigits, 'Europe/Vienna', 'ATU12345678'),
  euro('BE', 'Belgium', fourDigits, 'Europe/Brussels', 'BE0123456789'),
  euro('BG', 'Bulgaria', fourDigits, 'Europe/Sofia'),
  euro('HR', 'Croatia', fiveDigits, 'Europe/Zagreb', 'HR12345678901'),
  euro('CY', 'Cyprus', fourDigits, 'Asia/Nicosia', 'CY12345678L'),
  euro('EE', 'Estonia', fiveDigits, 'Europe/Tallinn'),
  euro('FI', 'Finland', fiveDigits, 'Europe/Helsinki', 'FI12345678'),
  euro('FR', 'France', fiveDigits, 'Europe/Paris', 'FR12345678901'),
  euro('DE', 'Germany', fiveDigits, 'Europe/Berlin'),
  euro(
    'GR',
    'Greece',
    { label: 'Postal code', pattern: /^\d{3}\s?\d{2}$/, example: '104 32' },
    'Europe/Athens',
    'EL123456789'
  ),
  euro(
    'IE',
    'Ireland',
    {
      label: 'Eircode',
      pattern: /^[A-Z]\d{2}\s?[A-Z\d]{4}$/,
      example: 'D02 X285'
    },
    'Europe/Dublin',
    'IE1234567T'
  ),
  euro('IT', 'Italy', fiveDigits, 'Europe/Rome', 'IT12345678901'),
  euro(
    'LV',
    'Latvia',
    { label: 'Postal code', pattern: /^(LV-)?\d{4}$/, example: 'LV-1010' },
    'Europe/Riga',
    'LV12345678901'
  ),
  euro(
    'LT',
    'Lithuania',
    { label: 'Postal code', pattern: /^(LT-)?\d{5}$/, example: 'LT-01100' },
    'Europe/Vilnius'
  ),
  euro(
    'LU',
    'Luxembourg',
    { label: 'Postal code', pattern: /^(L-)?\d{4}$/, example: 'L-1009' },
    'Europe/Luxembourg',
    'LU12345678'
  ),
  euro(
    'MT',
    'Malta',
    {
      label: 'Postal code',
      pattern: /^[A-Z]{3}\s?\d{4}$/,
      example: 'VLT 1117'
    },
    'Europe/Malta',
    'MT12345678'
  ),
  euro(
    'NL',
    'Netherlands',
    { label: 'Postal code', pattern: /^\d{4}\s?[A-Z]{2}$/, example: '1012 AB' },
    'Europe/Amsterdam',
    'NL123456789B01'
  ),
  euro(
    'PT',
    'Portugal',
    { label: 'Postal code', pattern: /^\d{4}-\d{3}$/, example: '1000-001' },
    'Europe/Lisbon'
  ),
  euro(
    'SK',
    'Slovakia',
    { label: 'Postal code', pattern: /^\d{3}\s?\d{2}$/, example: '811 01' },
    'Europe/Bratislava',
    'SK1234567890'
  ),
  euro('SI', 'Slovenia', fourDigits, 'Europe/Ljubljana', 'SI12345678'),
  euro('ES', 'Spain', fiveDigits, 'Europe/Madrid', 'ESA12345678')
]

/** Registry codes in registry order, for `z.enum` and pickers. */
export const COUNTRY_CODES = COUNTRIES.map(country => country.code)

const byCode = new Map(COUNTRIES.map(country => [country.code, country]))

export function isCountryCode(value: string): boolean {
  return byCode.has(value)
}

/** Registry entry for an ISO code. Throws for anything outside the registry. */
export function getCountry(code: string): CountryInfo {
  const country = byCode.get(code)
  if (!country) {
    throw new AppError(
      AppErrorCode.BAD_REQUEST,
      `Country ${code} is not supported.`
    )
  }
  return country
}

export type CountryFieldInput = {
  postalCode?: string | null
  gstin?: string | null
  pan?: string | null
  taxNumber?: string | null
}

export type CountryFieldIssue = { path: string[]; message: string }

const normalise = (value: string | null | undefined) =>
  (value ?? '').trim().toUpperCase()

/**
 * Postal-code and tax-id issues for a country, from the registry rules.
 * Fields the country does not declare are ignored here; the action nulls them.
 */
export function countryFieldIssues(
  code: string,
  data: CountryFieldInput
): CountryFieldIssue[] {
  const country = getCountry(code)
  const issues: CountryFieldIssue[] = []

  if (country.postalCode) {
    const postalCode = normalise(data.postalCode)
    if (!postalCode) {
      issues.push({
        path: ['postalCode'],
        message: `${country.postalCode.label} is required`
      })
    } else if (!country.postalCode.pattern.test(postalCode)) {
      issues.push({
        path: ['postalCode'],
        message: `Enter a valid ${country.postalCode.label.toLowerCase()}, for example ${country.postalCode.example}`
      })
    }
  }

  for (const field of country.taxIds) {
    const value = normalise(data[field.key])
    if (!value) {
      if (field.required) {
        issues.push({
          path: [field.key],
          message: `${field.label} is required for restaurants in ${country.name}`
        })
      }
      continue
    }
    if (!field.pattern.test(value)) {
      issues.push({
        path: [field.key],
        message: `Enter a valid ${field.label}, for example ${field.example}`
      })
    }
  }

  return issues
}
