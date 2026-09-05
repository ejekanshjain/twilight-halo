import { describe, expect, test } from 'bun:test'
import { CURRENCIES } from '~/lib/currency'
import { formatCurrency, formatCurrencyCompact } from '~/lib/format-currency'

describe('formatCurrency', () => {
  test('INR uses Indian grouping, not the viewer locale', () => {
    const formatted = formatCurrency('INR', 100000)
    expect(formatted).toContain('1,00,000.00')
    expect(formatted).not.toContain('100,000')
  })

  test('USD uses Western grouping', () => {
    const formatted = formatCurrency('USD', '100000')
    expect(formatted).toContain('100,000.00')
    expect(formatted).not.toContain('1,00,000')
  })

  test('three-decimal and zero-decimal currencies keep their digits', () => {
    expect(formatCurrency('KWD', '12.345')).toContain('12.345')
    expect(formatCurrency('KWD', '12.3')).toContain('12.300')
    expect(formatCurrency('KWD', '12.345')).toContain('KD')
    expect(formatCurrency('KWD', '12.345')).not.toContain('KWD')
    expect(formatCurrency('JPY', '1234')).toContain('1,234')
    expect(formatCurrency('JPY', '1234')).not.toContain('.')
  })

  test('symbols and signs', () => {
    expect(formatCurrency('GBP', '1234.5')).toBe('£1,234.50')
    expect(formatCurrency('EUR', '1234.5')).toBe('€1,234.50')
    expect(formatCurrency('USD', '-5')).toBe('-$5.00')
    expect(formatCurrency('USD', '0.005')).toBe('$0.01')
    expect(formatCurrency('USD', 0)).toBe('$0.00')
    expect(formatCurrency('AED', '1234.5')).toContain('AED')
  })

  test('prints only ASCII digits for every registered currency', () => {
    for (const entry of CURRENCIES) {
      const formatted = formatCurrency(entry.code, '1234567.891')
      expect(formatted).toMatch(/^[^\d]*[0-9][0-9.,]*$/)
    }
  })

  test('throws on an unknown code outside production', () => {
    expect(() => formatCurrency('XXX', 1)).toThrow()
  })
})

describe('formatCurrencyCompact', () => {
  test('INR compact uses lakh notation', () => {
    expect(formatCurrencyCompact('INR', 120000)).toContain('1.2L')
    expect(formatCurrencyCompact('INR', 1200000)).toContain('12L')
  })

  test('USD compact uses thousands and millions', () => {
    expect(formatCurrencyCompact('USD', 1200)).toContain('1.2K')
    expect(formatCurrencyCompact('USD', '1200000')).toContain('1.2M')
  })

  test('KWD compact rounds to one fraction digit with the symbol', () => {
    const formatted = formatCurrencyCompact('KWD', '1250')
    expect(formatted).toContain('1.3K')
    expect(formatted).toContain('KD')
  })
})
