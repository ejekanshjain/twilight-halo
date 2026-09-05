import { describe, expect, test } from 'bun:test'
import {
  CURRENCIES,
  CURRENCY_CODES,
  currencyDigits,
  currencySymbol,
  getCurrency,
  isCurrencyCode,
  moneyInputStep
} from '~/lib/currency'

describe('currency registry', () => {
  test('every entry has a unique ISO code, valid digits, symbol, and locale', () => {
    const codes = new Set<string>()
    for (const entry of CURRENCIES) {
      expect(entry.code).toMatch(/^[A-Z]{3}$/)
      expect(codes.has(entry.code)).toBe(false)
      codes.add(entry.code)
      expect([0, 2, 3]).toContain(entry.digits)
      expect(entry.symbol.length).toBeGreaterThan(0)
      expect(entry.name.length).toBeGreaterThan(0)
      expect(() => new Intl.NumberFormat(entry.locale)).not.toThrow()
    }
    expect(CURRENCY_CODES).toEqual(CURRENCIES.map(entry => entry.code))
  })

  test('digits match the Intl minor unit for every code', () => {
    for (const entry of CURRENCIES) {
      const intlDigits = new Intl.NumberFormat('en', {
        style: 'currency',
        currency: entry.code
      }).resolvedOptions().maximumFractionDigits
      expect([entry.code, intlDigits]).toEqual([entry.code, entry.digits])
    }
  })

  test('includes the launch set', () => {
    for (const code of ['INR', 'USD', 'GBP', 'EUR', 'AED', 'KWD', 'JPY']) {
      expect(CURRENCY_CODES as readonly string[]).toContain(code)
    }
  })

  test('getCurrency throws on unknown codes and is case sensitive', () => {
    expect(() => getCurrency('XXX')).toThrow()
    expect(() => getCurrency('usd')).toThrow()
    expect(isCurrencyCode('usd')).toBe(false)
    expect(isCurrencyCode('USD')).toBe(true)
  })

  test('digits, symbol, and input step per code', () => {
    expect(currencyDigits('USD')).toBe(2)
    expect(currencyDigits('KWD')).toBe(3)
    expect(currencyDigits('JPY')).toBe(0)
    expect(currencySymbol('INR')).toBe('₹')
    expect(currencySymbol('KWD')).toBe('KD')
    expect(moneyInputStep('JPY')).toBe('1')
    expect(moneyInputStep('USD')).toBe('0.01')
    expect(moneyInputStep('KWD')).toBe('0.001')
  })
})
