import { describe, expect, test } from 'bun:test'
import {
  COUNTRIES,
  COUNTRY_CODES,
  countryFieldIssues,
  getCountry,
  isCountryCode
} from '~/lib/country'
import { CURRENCY_CODES } from '~/lib/currency'

const issuePaths = (
  code: string,
  data: {
    postalCode?: string
    gstin?: string
    pan?: string
    taxNumber?: string
  }
) => countryFieldIssues(code, data).map(issue => issue.path.join('.'))

describe('country registry', () => {
  test('has 27 rows with unique codes, registered currencies, and valid zones', () => {
    expect(COUNTRIES.length).toBe(27)
    const codes = new Set<string>()
    for (const country of COUNTRIES) {
      expect(country.code).toMatch(/^[A-Z]{2}$/)
      expect(codes.has(country.code)).toBe(false)
      codes.add(country.code)
      expect(CURRENCY_CODES).toContain(country.currencyCode)
      expect(
        () =>
          new Intl.DateTimeFormat('en-US', {
            timeZone: country.defaultTimeZone
          })
      ).not.toThrow()
      if (country.postalCode) {
        expect(country.postalCode.example).toMatch(country.postalCode.pattern)
      }
      for (const field of country.taxIds) {
        expect(field.example).toMatch(field.pattern)
      }
    }
    expect(COUNTRY_CODES).toEqual(COUNTRIES.map(country => country.code))
  })

  test('euro-area rows map to EUR and defaults follow the market', () => {
    const euro = COUNTRIES.filter(country => country.currencyCode === 'EUR')
    expect(euro.length).toBe(21)
    for (const country of euro) {
      expect(country.taxRounding).toBe('invoice')
      expect(country.roundingMode).toBe('half_up')
    }
    expect(getCountry('IN')).toMatchObject({
      currencyCode: 'INR',
      taxRounding: 'line',
      roundingMode: 'half_up'
    })
    expect(getCountry('AE')).toMatchObject({
      currencyCode: 'AED',
      taxRounding: 'line',
      postalCode: null
    })
    expect(getCountry('JP')).toMatchObject({
      currencyCode: 'JPY',
      taxRounding: 'invoice',
      roundingMode: 'down'
    })
    expect(getCountry('US')).toMatchObject({
      currencyCode: 'USD',
      taxRounding: 'invoice'
    })
    expect(getCountry('GB')).toMatchObject({
      currencyCode: 'GBP',
      taxRounding: 'invoice'
    })
    expect(getCountry('KW')).toMatchObject({
      currencyCode: 'KWD',
      taxRounding: 'line'
    })
  })

  test('rejects display names and lowercase codes', () => {
    expect(isCountryCode('India')).toBe(false)
    expect(isCountryCode('in')).toBe(false)
    expect(isCountryCode('IN')).toBe(true)
    expect(() => getCountry('India')).toThrow()
  })
})

describe('countryFieldIssues', () => {
  test('India requires a 6-digit PIN, GSTIN, and PAN with formats', () => {
    expect(
      issuePaths('IN', {
        postalCode: '400001',
        gstin: '27AABCU9603R1ZM',
        pan: 'AABCU9603R'
      })
    ).toEqual([])
    expect(issuePaths('IN', { postalCode: '40001' })).toContain('postalCode')
    expect(issuePaths('IN', { postalCode: '040001' })).toContain('postalCode')
    expect(
      issuePaths('IN', { postalCode: '400001', gstin: '', pan: '' })
    ).toEqual(['gstin', 'pan'])
    expect(
      issuePaths('IN', {
        postalCode: '400001',
        gstin: '27AABCU9603R1Z',
        pan: 'AABCU96031'
      })
    ).toEqual(['gstin', 'pan'])
    const required = countryFieldIssues('IN', { postalCode: '400001' })
    expect(required.map(issue => issue.message)).toContain(
      'GSTIN is required for restaurants in India'
    )
  })

  test('United States accepts ZIP and ZIP+4 and ignores Indian tax ids', () => {
    expect(issuePaths('US', { postalCode: '10001' })).toEqual([])
    expect(issuePaths('US', { postalCode: '10001-1234' })).toEqual([])
    expect(issuePaths('US', { postalCode: '1000' })).toEqual(['postalCode'])
    expect(issuePaths('US', { postalCode: '10001', gstin: 'junk' })).toEqual([])
  })

  test('United Kingdom postcode and optional VAT number', () => {
    for (const postcode of ['SW1A 1AA', 'sw1a1aa', 'EC1A 1BB', 'M1 1AE']) {
      expect(issuePaths('GB', { postalCode: postcode })).toEqual([])
    }
    expect(issuePaths('GB', { postalCode: '12345' })).toEqual(['postalCode'])
    expect(
      issuePaths('GB', { postalCode: 'SW1A 1AA', taxNumber: 'GB123456789' })
    ).toEqual([])
    expect(
      issuePaths('GB', { postalCode: 'SW1A 1AA', taxNumber: '123456789' })
    ).toEqual(['taxNumber'])
    expect(issuePaths('GB', { postalCode: 'SW1A 1AA', taxNumber: '' })).toEqual(
      []
    )
  })

  test('UAE has no postal code and an optional 15-digit TRN', () => {
    expect(issuePaths('AE', { postalCode: '' })).toEqual([])
    expect(issuePaths('AE', {})).toEqual([])
    expect(issuePaths('AE', { taxNumber: '100123456700003' })).toEqual([])
    expect(issuePaths('AE', { taxNumber: '12345' })).toEqual(['taxNumber'])
  })

  test('Kuwait and Japan postal codes, Japan registration number', () => {
    expect(issuePaths('KW', { postalCode: '12345' })).toEqual([])
    expect(issuePaths('KW', { postalCode: '1234' })).toEqual(['postalCode'])
    expect(issuePaths('JP', { postalCode: '100-0001' })).toEqual([])
    expect(issuePaths('JP', { postalCode: '1000001' })).toEqual([])
    expect(issuePaths('JP', { postalCode: '10000' })).toEqual(['postalCode'])
    expect(
      issuePaths('JP', { postalCode: '100-0001', taxNumber: 'T1234567890123' })
    ).toEqual([])
    expect(
      issuePaths('JP', { postalCode: '100-0001', taxNumber: '1234567890123' })
    ).toEqual(['taxNumber'])
  })

  test('euro-area postal formats', () => {
    const ok: Array<[string, string]> = [
      ['NL', '1012 AB'],
      ['NL', '1012AB'],
      ['IE', 'D02 X285'],
      ['PT', '1000-001'],
      ['GR', '104 32'],
      ['MT', 'VLT 1117'],
      ['LV', 'LV-1010'],
      ['LT', 'LT-01100'],
      ['LT', '01100'],
      ['DE', '10115'],
      ['FR', '75001'],
      ['AT', '1010'],
      ['SK', '811 01'],
      ['LU', 'L-1009']
    ]
    for (const [code, postal] of ok) {
      expect([code, issuePaths(code, { postalCode: postal })]).toEqual([
        code,
        []
      ])
    }
    expect(issuePaths('NL', { postalCode: '10115' })).toEqual(['postalCode'])
    expect(issuePaths('DE', { postalCode: '1012 AB' })).toEqual(['postalCode'])
    expect(issuePaths('PT', { postalCode: '75001' })).toEqual(['postalCode'])
    expect(
      issuePaths('DE', { postalCode: '10115', taxNumber: 'DE123456789' })
    ).toEqual([])
    expect(issuePaths('DE', { postalCode: '10115', taxNumber: '123' })).toEqual(
      ['taxNumber']
    )
  })

  test('a required postal code that is missing is reported once', () => {
    expect(issuePaths('DE', {})).toEqual(['postalCode'])
    expect(issuePaths('DE', { postalCode: '   ' })).toEqual(['postalCode'])
  })
})
