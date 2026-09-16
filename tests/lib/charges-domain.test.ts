import { describe, expect, test } from 'bun:test'
import { defaultChargeApply } from '~/lib/charges-domain'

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
