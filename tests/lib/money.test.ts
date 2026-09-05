import { describe, expect, test } from 'bun:test'
import Decimal from 'decimal.js'
import { MAX_MONEY_AMOUNT } from '~/lib/constants'
import { AppError } from '~/lib/errors'
import {
  assertMoneyBound,
  compareMoney,
  isAtScale,
  money,
  moneyEq,
  moneyGt,
  moneyGte,
  moneyLt,
  moneyString,
  roundMoney,
  sumMoney
} from '~/lib/money'

describe('roundMoney', () => {
  test('rounds half up by default, on decimal digits not binary', () => {
    expect(roundMoney('1.005', 2).toString()).toBe('1.01')
    expect(roundMoney('2.675', 2).toString()).toBe('2.68')
    expect(roundMoney('0.125', 2).toString()).toBe('0.13')
    expect(roundMoney('0.115', 2).toString()).toBe('0.12')
    expect(roundMoney('1.0005', 3).toString()).toBe('1.001')
    expect(roundMoney('1234.5', 0).toString()).toBe('1235')
    expect(roundMoney('1234.4999', 0).toString()).toBe('1234')
  })

  test('supports down and up modes', () => {
    expect(roundMoney('0.824175', 2, 'down').toString()).toBe('0.82')
    expect(roundMoney('123.5', 0, 'down').toString()).toBe('123')
    expect(roundMoney('0.0625', 3, 'down').toString()).toBe('0.062')
    expect(roundMoney('0.824175', 2, 'up').toString()).toBe('0.83')
    expect(roundMoney('123.1', 0, 'up').toString()).toBe('124')
    expect(roundMoney('0.0621', 3, 'up').toString()).toBe('0.063')
  })

  test('is idempotent on values already at scale', () => {
    expect(roundMoney('10.81', 2).toString()).toBe('10.81')
    expect(roundMoney(roundMoney('10.815', 2), 2).toString()).toBe('10.82')
  })

  test('accepts numbers and Decimals', () => {
    expect(roundMoney(1.005, 2).toString()).toBe('1.01')
    expect(roundMoney(new Decimal('0.125'), 2).toString()).toBe('0.13')
  })
})

describe('moneyString', () => {
  test('prints fixed notation at the given scale', () => {
    expect(moneyString('12', 3)).toBe('12.000')
    expect(moneyString('5', 0)).toBe('5')
    expect(moneyString('10.5000', 2)).toBe('10.50')
    expect(moneyString(roundMoney(1e-7, 2), 2)).toBe('0.00')
    expect(moneyString('9999999999.99', 2)).toBe('9999999999.99')
  })

  test('never prints an exponent or a negative zero', () => {
    expect(moneyString('0.0000000001', 10)).toBe('0.0000000001')
    expect(moneyString('1e-10', 10)).not.toContain('e')
    expect(moneyString('1e21', 0)).toBe('1000000000000000000000')
    expect(moneyString(roundMoney('-0.004', 2), 2)).toBe('0.00')
  })

  test('rejects values that carry more decimals than the scale', () => {
    expect(() => moneyString('10.005', 2)).toThrow(AppError)
    expect(() => moneyString('1.5', 0)).toThrow(AppError)
    expect(() => moneyString('1.2345', 3)).toThrow(AppError)
  })
})

describe('money and isAtScale', () => {
  test('rejects non-numeric input', () => {
    for (const bad of ['abc', 'NaN', 'Infinity', '', '1e']) {
      expect(() => money(bad)).toThrow(AppError)
    }
    expect(() => money(Number.NaN)).toThrow(AppError)
    expect(() => money(Number.POSITIVE_INFINITY)).toThrow(AppError)
  })

  test('isAtScale ignores trailing zeros and counts real decimals', () => {
    expect(isAtScale('10.005', 2)).toBe(false)
    expect(isAtScale('10.50', 2)).toBe(true)
    expect(isAtScale('10.500', 2)).toBe(true)
    expect(isAtScale('1', 0)).toBe(true)
    expect(isAtScale('1.0', 0)).toBe(true)
    expect(isAtScale('1.5', 0)).toBe(false)
    expect(isAtScale('1.2345', 3)).toBe(false)
    expect(isAtScale('1.234', 3)).toBe(true)
  })
})

describe('comparison and sums', () => {
  test('compares after rounding to the scale', () => {
    expect(compareMoney('10.004', '10.00', 2)).toBe(0)
    expect(compareMoney('10.005', '10.00', 2)).toBe(1)
    expect(compareMoney('9.99', '10.00', 2)).toBe(-1)
    expect(moneyEq('1.000', '1', 3)).toBe(true)
    expect(moneyGt('1.001', '1', 3)).toBe(true)
    expect(moneyGte('1', '1', 0)).toBe(true)
    expect(moneyLt('0.999', '1', 3)).toBe(true)
  })

  test('sums exactly', () => {
    expect(sumMoney(['0.1', '0.2'], 2).toString()).toBe('0.3')
    expect(sumMoney([], 2).toString()).toBe('0')
    expect(sumMoney(['0.10', '0.20', '0.70'], 2).toString()).toBe('1')
    const cents = Array.from({ length: 10_000 }, () => '0.01')
    expect(moneyString(sumMoney(cents, 2), 2)).toBe('100.00')
  })

  test('sum rejects an input below the scale', () => {
    expect(() => sumMoney(['0.125', '1'], 2)).toThrow(AppError)
  })
})

describe('assertMoneyBound', () => {
  test('passes at the cap and throws above it', () => {
    expect(() =>
      assertMoneyBound(String(MAX_MONEY_AMOUNT), 'Total')
    ).not.toThrow()
    expect(() => assertMoneyBound('10000000000.00', 'Total')).toThrow(AppError)
  })
})

describe('global Decimal config', () => {
  test('rounding does not depend on the stock decimal.js settings', () => {
    const previous = Decimal.rounding
    Decimal.set({ rounding: Decimal.ROUND_DOWN })
    try {
      expect(roundMoney('1.005', 2).toString()).toBe('1.01')
      expect(moneyString(sumMoney(['0.1', '0.2'], 2), 2)).toBe('0.30')
    } finally {
      Decimal.set({ rounding: previous })
    }
  })
})
