import { describe, expect, test } from 'bun:test'
import { upsertCategorySchema } from '~/app/(app)/actions/categories.validation'
import { upsertMenuItemSchema } from '~/app/(app)/actions/menu.validation'
import {
  createRestaurantSchema,
  updateRestaurantSettingsSchema
} from '~/app/(app)/actions/restaurants.validation'
import { upsertTableSchema } from '~/app/(app)/actions/tables.validation'
import {
  MAX_CITY_LENGTH,
  MAX_DESCRIPTION_LENGTH,
  MAX_GSTIN_LENGTH,
  MAX_IMAGE_URL_LENGTH,
  MAX_PAN_LENGTH,
  MAX_SORT_ORDER,
  MAX_STATE_LENGTH,
  MAX_TABLE_CAPACITY,
  MIN_SORT_ORDER
} from '~/lib/constants'
import {
  addressSchema,
  optionalTextValidation,
  slugifyName,
  slugValidation,
  sortOrderValidation,
  tableCapacityValidation
} from '~/lib/validations'

describe('addressSchema and restaurant address fields', () => {
  test('accepts values within column lengths', () => {
    expect(
      addressSchema.safeParse({
        addressLine1: '12 MG Road',
        addressLine2: '',
        city: 'Mumbai',
        state: 'MH',
        postalCode: '400001',
        country: 'IN'
      }).success
    ).toBe(true)
  })

  test('rejects city and state past varchar(100)', () => {
    expect(
      addressSchema.safeParse({
        addressLine1: '12 MG Road',
        city: 'c'.repeat(MAX_CITY_LENGTH + 1),
        state: '',
        postalCode: '400001',
        country: 'IN'
      }).success
    ).toBe(false)

    expect(
      addressSchema.safeParse({
        addressLine1: '12 MG Road',
        city: 'Mumbai',
        state: 's'.repeat(MAX_STATE_LENGTH + 1),
        postalCode: '400001',
        country: 'IN'
      }).success
    ).toBe(false)
  })

  test('createRestaurantSchema uses the same city ceiling', () => {
    const result = createRestaurantSchema.safeParse({
      name: 'Cafe',
      slug: 'cafe-bounds',
      phone: '9876543210',
      email: 'cafe@example.com',
      addressLine1: '1 St',
      city: 'c'.repeat(MAX_CITY_LENGTH + 1),
      postalCode: '400001',
      country: 'IN',
      timezone: 'Asia/Kolkata',
      gstin: '27AABCU9603R1ZM',
      pan: 'AABCU9603R'
    })
    expect(result.success).toBe(false)
  })
})

describe('slugValidation and slugifyName', () => {
  test('accepts lowercase hyphenated slugs', () => {
    expect(slugValidation.parse('patio-9')).toBe('patio-9')
  })

  test('rejects path segments and query characters', () => {
    expect(slugValidation.safeParse('../../admin').success).toBe(false)
    expect(slugValidation.safeParse('admin?x=1').success).toBe(false)
    expect(slugValidation.safeParse('has space').success).toBe(false)
  })

  test('slugifyName empties emoji-only names', () => {
    expect(slugifyName('🍕🍕')).toBe('')
  })
})

describe('text and integer ceilings', () => {
  test('optionalTextValidation rejects overlong descriptions', () => {
    expect(
      optionalTextValidation.safeParse('x'.repeat(MAX_DESCRIPTION_LENGTH + 1))
        .success
    ).toBe(false)
    expect(
      optionalTextValidation.safeParse('x'.repeat(MAX_DESCRIPTION_LENGTH))
        .success
    ).toBe(true)
  })

  test('table capacity stays inside the safe range', () => {
    expect(tableCapacityValidation.safeParse(0).success).toBe(false)
    expect(
      tableCapacityValidation.safeParse(MAX_TABLE_CAPACITY + 1).success
    ).toBe(false)
    expect(tableCapacityValidation.parse(MAX_TABLE_CAPACITY)).toBe(
      MAX_TABLE_CAPACITY
    )
  })

  test('sortOrder allows pin-to-front negatives and rejects int4-scale values', () => {
    expect(sortOrderValidation.parse(MIN_SORT_ORDER)).toBe(MIN_SORT_ORDER)
    expect(sortOrderValidation.parse(MAX_SORT_ORDER)).toBe(MAX_SORT_ORDER)
    expect(sortOrderValidation.safeParse(MAX_SORT_ORDER + 1).success).toBe(
      false
    )
  })

  test('menu and category schemas apply description and sortOrder ceilings', () => {
    expect(
      upsertMenuItemSchema.safeParse({
        restaurantId: 'restaurant_x',
        name: 'Item',
        type: 'veg',
        price: '10',
        description: 'd'.repeat(MAX_DESCRIPTION_LENGTH + 1),
        imageUrls: []
      }).success
    ).toBe(false)

    expect(
      upsertCategorySchema.safeParse({
        restaurantId: 'restaurant_x',
        name: 'Cat',
        sortOrder: 9_999_999_999
      }).success
    ).toBe(false)

    expect(
      upsertMenuItemSchema.safeParse({
        restaurantId: 'restaurant_x',
        name: 'Item',
        type: 'veg',
        price: '10',
        imageUrls: ['u'.repeat(MAX_IMAGE_URL_LENGTH + 1)]
      }).success
    ).toBe(false)
  })

  test('GSTIN and PAN lengths match Indian identifiers', () => {
    const base = {
      name: 'Cafe',
      slug: 'cafe-tax',
      phone: '9876543210',
      email: 'cafe@example.com',
      addressLine1: '1 St',
      city: 'Mumbai',
      postalCode: '400001',
      country: 'IN' as const,
      timezone: 'Asia/Kolkata'
    }

    expect(
      createRestaurantSchema.safeParse({
        ...base,
        gstin: 'G'.repeat(MAX_GSTIN_LENGTH + 1),
        pan: 'AABCU9603R'
      }).success
    ).toBe(false)

    expect(
      createRestaurantSchema.safeParse({
        ...base,
        gstin: '27AABCU9603R1ZM',
        pan: 'P'.repeat(MAX_PAN_LENGTH + 1)
      }).success
    ).toBe(false)
  })

  test('table schema rejects invalid slugs and huge capacity', () => {
    expect(
      upsertTableSchema.safeParse({
        restaurantId: 'restaurant_x',
        name: 'Patio',
        slug: '../../admin',
        capacity: 4
      }).success
    ).toBe(false)

    expect(
      upsertTableSchema.safeParse({
        restaurantId: 'restaurant_x',
        name: 'Patio',
        capacity: 9_999_999_999
      }).success
    ).toBe(false)
  })

  test('settings schema accepts confirmSlugChange and omits country/currency', () => {
    const result = updateRestaurantSettingsSchema.safeParse({
      id: 'restaurant_x',
      name: 'Cafe',
      slug: 'cafe-slug',
      phone: '9876543210',
      email: 'cafe@example.com',
      addressLine1: '1 St',
      city: 'Mumbai',
      postalCode: '400001',
      timezone: 'Asia/Kolkata',
      gstin: '27AABCU9603R1ZM',
      pan: 'AABCU9603R',
      taxNumber: '',
      taxRounding: 'line',
      roundingMode: 'half_up',
      enableOrdering: false,
      enablePayment: false,
      confirmSlugChange: true
    })
    expect(result.success).toBe(true)
    if (result.success) {
      expect('country' in result.data).toBe(false)
      expect('currencyCode' in result.data).toBe(false)
    }
  })
})
