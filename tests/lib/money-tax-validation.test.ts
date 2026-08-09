import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { recordPaymentSchema } from '~/app/(app)/actions/invoices.validation'
import { upsertMenuItemSchema } from '~/app/(app)/actions/menu.validation'
import { upsertTableSchema } from '~/app/(app)/actions/tables.validation'
import { upsertTaxRateSchema } from '~/app/(app)/actions/tax-classes.validation'
import {
  MAX_CITY_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_MONEY_AMOUNT,
  MAX_PAYMENT_BACKDATE_DAYS,
  MAX_PAYMENT_FUTURE_DAYS,
  MAX_TABLE_CAPACITY,
  MAX_TAX_RATE_PERCENT
} from '~/lib/constants'
import {
  addressFieldsValidation,
  moneyAmountValidation,
  optionalTextValidation,
  paymentReceivedAtValidation,
  slugValidation,
  taxRatePercentValidation
} from '~/lib/validations'

const MS_PER_DAY = 24 * 60 * 60 * 1000
const FIXED_NOW = new Date('2024-06-15T12:00:00.000Z')

afterEach(() => {
  setSystemTime()
})

describe('taxRatePercentValidation', () => {
  test('accepts rates from 0 through the percentage ceiling', () => {
    expect(taxRatePercentValidation.parse(0)).toBe(0)
    expect(taxRatePercentValidation.parse(2.5)).toBe(2.5)
    expect(taxRatePercentValidation.parse(MAX_TAX_RATE_PERCENT)).toBe(
      MAX_TAX_RATE_PERCENT
    )
  })

  test('rejects a 250-for-25 typo and values past the ceiling', () => {
    expect(taxRatePercentValidation.safeParse(250).success).toBe(false)
    expect(
      taxRatePercentValidation.safeParse(MAX_TAX_RATE_PERCENT + 0.0001).success
    ).toBe(false)
    expect(taxRatePercentValidation.safeParse(1_000_000).success).toBe(false)
  })

  test('rejects negative rates and non-finite numbers', () => {
    expect(taxRatePercentValidation.safeParse(-1).success).toBe(false)
    expect(
      taxRatePercentValidation.safeParse(Number.POSITIVE_INFINITY).success
    ).toBe(false)
    expect(taxRatePercentValidation.safeParse(Number.NaN).success).toBe(false)
  })

  test('upsertTaxRateSchema applies the same ceiling', () => {
    expect(
      upsertTaxRateSchema.safeParse({ name: 'CGST', rate: 250 }).success
    ).toBe(false)
    expect(
      upsertTaxRateSchema.safeParse({ name: 'CGST', rate: 2.5 }).success
    ).toBe(true)
  })
})

describe('moneyAmountValidation', () => {
  test('accepts amounts within decimal(18,8)', () => {
    expect(moneyAmountValidation.parse(0)).toBe(0)
    expect(moneyAmountValidation.parse(199.99)).toBe(199.99)
    expect(moneyAmountValidation.parse(MAX_MONEY_AMOUNT)).toBe(MAX_MONEY_AMOUNT)
  })

  test('rejects values that would overflow decimal(18,8)', () => {
    expect(moneyAmountValidation.safeParse(1e21).success).toBe(false)
    expect(moneyAmountValidation.safeParse(MAX_MONEY_AMOUNT + 1).success).toBe(
      false
    )
    expect(
      moneyAmountValidation.safeParse(Number.POSITIVE_INFINITY).success
    ).toBe(false)
  })

  test('rejects negative amounts', () => {
    expect(moneyAmountValidation.safeParse(-0.01).success).toBe(false)
  })
})

describe('address and bound field validations', () => {
  test('city and state match column lengths', () => {
    expect(
      addressFieldsValidation.city.safeParse('C'.repeat(MAX_CITY_LENGTH))
        .success
    ).toBe(true)
    expect(
      addressFieldsValidation.city.safeParse('C'.repeat(MAX_CITY_LENGTH + 1))
        .success
    ).toBe(false)
    expect(
      addressFieldsValidation.state.safeParse('S'.repeat(101)).success
    ).toBe(false)
  })

  test('optional text rejects oversized descriptions', () => {
    expect(
      optionalTextValidation.safeParse('x'.repeat(MAX_DESCRIPTION_LENGTH))
        .success
    ).toBe(true)
    expect(
      optionalTextValidation.safeParse('x'.repeat(MAX_DESCRIPTION_LENGTH + 1))
        .success
    ).toBe(false)
  })

  test('slug rejects path segments and empty values', () => {
    expect(slugValidation.safeParse('patio-9').success).toBe(true)
    expect(slugValidation.safeParse('../../admin').success).toBe(false)
    expect(slugValidation.safeParse('').success).toBe(false)
    expect(slugValidation.safeParse('🍕').success).toBe(false)
  })

  test('table capacity rejects int4-overflowing values', () => {
    expect(
      upsertTableSchema.safeParse({
        restaurantId: 'restaurant_test',
        name: 'Patio',
        capacity: 9_999_999_999,
        isActive: true
      }).success
    ).toBe(false)
    expect(
      upsertTableSchema.safeParse({
        restaurantId: 'restaurant_test',
        name: 'Patio',
        capacity: MAX_TABLE_CAPACITY,
        isActive: true
      }).success
    ).toBe(true)
  })
})

describe('upsertMenuItemSchema price bounds', () => {
  const base = {
    restaurantId: 'restaurant_test',
    name: 'Paneer Tikka',
    type: 'veg' as const,
    status: 'active' as const,
    categoryId: 'menu_category_test'
  }

  test('rejects prices above the money ceiling', () => {
    const result = upsertMenuItemSchema.safeParse({
      ...base,
      price: 1e21
    })
    expect(result.success).toBe(false)
  })

  test('rejects compareAtPrice below price', () => {
    const result = upsertMenuItemSchema.safeParse({
      ...base,
      price: 200,
      compareAtPrice: 150
    })
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(
        result.error.issues.some(issue => issue.path.includes('compareAtPrice'))
      ).toBe(true)
    }
  })

  test('accepts compareAtPrice equal to or above price', () => {
    expect(
      upsertMenuItemSchema.safeParse({
        ...base,
        price: 200,
        compareAtPrice: 200
      }).success
    ).toBe(true)
    expect(
      upsertMenuItemSchema.safeParse({
        ...base,
        price: 200,
        compareAtPrice: 250
      }).success
    ).toBe(true)
  })

  test('accepts an item with no compareAtPrice', () => {
    expect(
      upsertMenuItemSchema.safeParse({
        ...base,
        price: 200
      }).success
    ).toBe(true)
  })
})

describe('paymentReceivedAtValidation', () => {
  test('accepts omitted receivedAt', () => {
    expect(paymentReceivedAtValidation.safeParse(undefined).success).toBe(true)
  })

  test('accepts dates within the backdate and future windows', () => {
    setSystemTime(FIXED_NOW)

    const withinPast = new Date(
      FIXED_NOW.getTime() - (MAX_PAYMENT_BACKDATE_DAYS - 1) * MS_PER_DAY
    )
    const withinFuture = new Date(
      FIXED_NOW.getTime() + (MAX_PAYMENT_FUTURE_DAYS - 0.5) * MS_PER_DAY
    )

    expect(paymentReceivedAtValidation.safeParse(withinPast).success).toBe(true)
    expect(paymentReceivedAtValidation.safeParse(withinFuture).success).toBe(
      true
    )
    expect(paymentReceivedAtValidation.safeParse(FIXED_NOW).success).toBe(true)
  })

  test('rejects backdating past the closed-period window', () => {
    setSystemTime(FIXED_NOW)

    const tooOld = new Date(
      FIXED_NOW.getTime() - (MAX_PAYMENT_BACKDATE_DAYS + 1) * MS_PER_DAY
    )
    const result = paymentReceivedAtValidation.safeParse(tooOld)
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(/days in the past/)
    }
  })

  test('rejects forward-dating past the future window', () => {
    setSystemTime(FIXED_NOW)

    const tooFar = new Date(
      FIXED_NOW.getTime() + (MAX_PAYMENT_FUTURE_DAYS + 1) * MS_PER_DAY
    )
    const result = paymentReceivedAtValidation.safeParse(tooFar)
    expect(result.success).toBe(false)
    if (!result.success) {
      expect(result.error.issues[0]?.message).toMatch(/days in the future/)
    }
  })

  test('recordPaymentSchema applies receivedAt bounds', () => {
    setSystemTime(FIXED_NOW)

    const base = {
      restaurantId: 'restaurant_test',
      invoiceId: 'invoice_test',
      method: 'cash' as const,
      amount: '10.00'
    }

    expect(
      recordPaymentSchema.safeParse({
        ...base,
        receivedAt: new Date(
          FIXED_NOW.getTime() - (MAX_PAYMENT_BACKDATE_DAYS + 30) * MS_PER_DAY
        )
      }).success
    ).toBe(false)

    expect(
      recordPaymentSchema.safeParse({
        ...base,
        receivedAt: new Date(
          FIXED_NOW.getTime() + (MAX_PAYMENT_FUTURE_DAYS + 30) * MS_PER_DAY
        )
      }).success
    ).toBe(false)

    expect(
      recordPaymentSchema.safeParse({
        ...base,
        receivedAt: FIXED_NOW
      }).success
    ).toBe(true)
  })
})
