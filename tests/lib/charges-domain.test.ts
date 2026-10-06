import { describe, expect, test } from 'bun:test'
import {
  chargeLabel,
  chargeNotice,
  chargeValueLabel,
  defaultChargeApply
} from '~/lib/charges-domain'
import { formatCurrency } from '~/lib/format-currency'

const taxClass = (
  values: Partial<{
    isDefault: boolean
    isActive: boolean
    includedInPrice: boolean
  }>
) => ({ isDefault: false, isActive: true, includedInPrice: false, ...values })

describe('default calculate-on for a new charge', () => {
  test('follows whether the default tax class includes tax in the price', () => {
    expect(
      defaultChargeApply([
        taxClass({ isDefault: true, includedInPrice: true }),
        taxClass({ includedInPrice: false })
      ])
    ).toBe('after_tax')
    expect(
      defaultChargeApply([
        taxClass({ isDefault: true, includedInPrice: false }),
        taxClass({ includedInPrice: true })
      ])
    ).toBe('before_tax')
  })

  test('falls back to before tax with no active default class', () => {
    expect(defaultChargeApply([])).toBe('before_tax')
    expect(
      defaultChargeApply([
        taxClass({ isDefault: true, isActive: false, includedInPrice: true })
      ])
    ).toBe('before_tax')
    expect(defaultChargeApply([taxClass({ includedInPrice: true })])).toBe(
      'before_tax'
    )
  })
})

describe('charge labels on an order', () => {
  test('a percentage charge prints its rate; a flat charge prints only the name', () => {
    expect(
      chargeLabel({ name: 'Service charge', type: 'percentage', value: '10' })
    ).toBe('Service charge 10%')
    expect(
      chargeLabel({ name: 'Packaging fee', type: 'flat', value: '20.00' })
    ).toBe('Packaging fee')
  })

  test('the value beside a charge is a percent or a currency amount', () => {
    expect(chargeValueLabel({ type: 'percentage', value: '10' }, 'INR')).toBe(
      '10%'
    )
    expect(chargeValueLabel({ type: 'flat', value: '20.00' }, 'INR')).toBe(
      formatCurrency('INR', '20.00')
    )
  })

  test('the guest notice lists every charge and is empty with none', () => {
    expect(chargeNotice([], 'INR')).toBeNull()
    expect(
      chargeNotice(
        [
          {
            name: 'Service charge',
            type: 'percentage',
            value: '10',
            plusTax: true
          },
          {
            name: 'Packaging fee',
            type: 'flat',
            value: '20.00',
            plusTax: false
          }
        ],
        'INR'
      )
    ).toBe(
      `Every order includes Service charge (10% plus tax) and Packaging fee (${formatCurrency('INR', '20.00')}).`
    )
  })
})
