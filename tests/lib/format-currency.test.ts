import { describe, expect, test } from 'bun:test'
import { formatCurrency, formatCurrencyCompact } from '~/lib/format-currency'

describe('formatCurrency', () => {
  test('INR uses Indian grouping, not the viewer locale', () => {
    const formatted = formatCurrency('INR', 100000)
    expect(formatted).toContain('1,00,000')
    expect(formatted).not.toContain('100,000')
  })

  test('USD uses Western grouping', () => {
    const formatted = formatCurrency('USD', 100000)
    expect(formatted).toContain('100,000')
    expect(formatted).not.toContain('1,00,000')
  })
})

describe('formatCurrencyCompact', () => {
  test('INR compact uses lakh notation', () => {
    expect(formatCurrencyCompact('INR', 120000)).toContain('1.2L')
    expect(formatCurrencyCompact('INR', 1200000)).toContain('12L')
  })

  test('USD compact uses thousands and millions', () => {
    expect(formatCurrencyCompact('USD', 1200)).toContain('1.2K')
    expect(formatCurrencyCompact('USD', 1200000)).toContain('1.2M')
  })
})
