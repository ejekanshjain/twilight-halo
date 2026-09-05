import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { recordPaymentSchema } from '~/app/(app)/actions/invoices.validation'
import { upsertMenuItemSchema } from '~/app/(app)/actions/menu.validation'
import { createRestaurantWithMenuSchema } from '~/app/(app)/actions/restaurants.validation'
import { upsertTableSchema } from '~/app/(app)/actions/tables.validation'
import { upsertTaxRateSchema } from '~/app/(app)/actions/tax-classes.validation'
import {
  MAX_CITY_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_PAYMENT_BACKDATE_DAYS,
  MAX_PAYMENT_FUTURE_DAYS,
  MAX_TABLE_CAPACITY,
  MAX_TAX_RATE_PERCENT
} from '~/lib/constants'
import {
  addressFieldsValidation,
  assertAtCurrencyScale,
  moneyStringValidation,
  optionalTextValidation,
  paymentReceivedAtValidation,
  phoneValidation,
  positiveMoneyStringValidation,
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
      price: '10000000000'
    })
    expect(result.success).toBe(false)
  })

  test('rejects compareAtPrice below price', () => {
    const result = upsertMenuItemSchema.safeParse({
      ...base,
      price: '200',
      compareAtPrice: '150'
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
        price: '200',
        compareAtPrice: '200'
      }).success
    ).toBe(true)
    expect(
      upsertMenuItemSchema.safeParse({
        ...base,
        price: '200',
        compareAtPrice: '250'
      }).success
    ).toBe(true)
  })

  test('accepts an item with no compareAtPrice', () => {
    expect(
      upsertMenuItemSchema.safeParse({
        ...base,
        price: '200'
      }).success
    ).toBe(true)
  })

  // Zod 4 runs the object refine even when a field failed, so the compare-at
  // comparison must not parse text the field check already rejected.
  test('reports blank or malformed money text as a field issue, not a throw', () => {
    const cases = [
      { input: { price: '', compareAtPrice: '20' }, path: 'price' },
      { input: { price: 'abc', compareAtPrice: '20' }, path: 'price' },
      {
        input: { price: '10.00', compareAtPrice: 'abc' },
        path: 'compareAtPrice'
      }
    ]
    for (const { input, path } of cases) {
      const result = upsertMenuItemSchema.safeParse({ ...base, ...input })
      expect(result.success).toBe(false)
      if (!result.success) {
        expect(
          result.error.issues.map(issue => issue.path.join('.'))
        ).toContain(path)
      }
    }
  })
})

describe('createRestaurantWithMenuSchema initial prices', () => {
  const restaurant = {
    name: 'Dar Al Machboos',
    slug: 'dar-al-machboos',
    phone: '22345678',
    email: 'owner@example.com',
    addressLine1: 'Block 4',
    addressLine2: '',
    city: 'Salmiya',
    state: '',
    postalCode: '13001',
    country: 'KW',
    timezone: 'Asia/Kuwait',
    gstin: '',
    pan: '',
    taxNumber: '',
    billingEmail: ''
  }
  const item = (price: string) => ({
    name: 'Karak Tea',
    type: 'veg' as const,
    category: { name: 'Drinks', description: '' },
    description: '',
    price
  })
  const pricePaths = (
    result: ReturnType<typeof createRestaurantWithMenuSchema.safeParse>
  ) =>
    result.success ? [] : result.error.issues.map(issue => issue.path.join('.'))

  test('accepts a price at the currency scale', () => {
    expect(
      createRestaurantWithMenuSchema.safeParse({
        ...restaurant,
        menuItems: [item('0.375')]
      }).success
    ).toBe(true)
  })

  test('rejects a price below the currency scale on the item path', () => {
    const result = createRestaurantWithMenuSchema.safeParse({
      ...restaurant,
      menuItems: [item('0.3755')]
    })
    expect(result.success).toBe(false)
    expect(pricePaths(result)).toContain('menuItems.0.price')
  })

  // A new row in the wizard starts with an empty price; the scale check must
  // leave malformed text to the field check instead of parsing it.
  test('reports a blank or malformed price as a field issue, not a throw', () => {
    for (const price of ['', 'abc']) {
      const result = createRestaurantWithMenuSchema.safeParse({
        ...restaurant,
        menuItems: [item(price)]
      })
      expect(result.success).toBe(false)
      expect(pricePaths(result)).toContain('menuItems.0.price')
    }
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

describe('moneyStringValidation', () => {
  test('accepts decimal text up to the ISO maximum of fraction digits', () => {
    expect(moneyStringValidation.parse('0')).toBe('0')
    expect(moneyStringValidation.parse(' 12.50 ')).toBe('12.50')
    expect(moneyStringValidation.parse('1.2345')).toBe('1.2345')
    expect(moneyStringValidation.parse('9999999999.99')).toBe('9999999999.99')
  })

  test('rejects junk, exponents, signs, and values above the cap', () => {
    for (const bad of [
      'abc',
      '1e3',
      '-1',
      '.5',
      '1.',
      '10,50',
      '1.23456',
      '',
      '10000000000'
    ]) {
      expect([bad, moneyStringValidation.safeParse(bad).success]).toEqual([
        bad,
        false
      ])
    }
  })

  test('positive variant rejects zero', () => {
    expect(positiveMoneyStringValidation.safeParse('0').success).toBe(false)
    expect(positiveMoneyStringValidation.safeParse('0.00').success).toBe(false)
    expect(positiveMoneyStringValidation.safeParse('0.001').success).toBe(true)
  })
})

describe('assertAtCurrencyScale', () => {
  test('accepts amounts at or below the currency scale', () => {
    expect(() => assertAtCurrencyScale('10.50', 'USD')).not.toThrow()
    expect(() => assertAtCurrencyScale('10.500', 'USD')).not.toThrow()
    expect(() => assertAtCurrencyScale('1.250', 'KWD')).not.toThrow()
    expect(() => assertAtCurrencyScale('1357', 'JPY')).not.toThrow()
    expect(() => assertAtCurrencyScale('1357.0', 'JPY')).not.toThrow()
  })

  test('rejects amounts below the scale with a currency-specific message', () => {
    expect(() => assertAtCurrencyScale('10.005', 'USD')).toThrow(
      'Amounts in USD use up to 2 decimal places.'
    )
    expect(() => assertAtCurrencyScale('1.2505', 'KWD', 'Price')).toThrow(
      'Prices in KWD use up to 3 decimal places.'
    )
    expect(() => assertAtCurrencyScale('1.5', 'JPY')).toThrow(
      'Amounts in JPY have no decimal places.'
    )
  })
})

describe('phoneValidation', () => {
  test('counts digits, not characters', () => {
    expect(phoneValidation.safeParse('22345678').success).toBe(true)
    expect(phoneValidation.safeParse('+965 2234 5678').success).toBe(true)
    expect(phoneValidation.safeParse('+1 (555) 123-4567').success).toBe(true)
    expect(phoneValidation.safeParse('123456').success).toBe(false)
    expect(phoneValidation.safeParse('1234567890123456').success).toBe(false)
    expect(phoneValidation.safeParse('call me').success).toBe(false)
  })
})
