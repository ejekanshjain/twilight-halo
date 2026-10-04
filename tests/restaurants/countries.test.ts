import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { getDistinctCountries } from '~/app/(admin)/actions/restaurants'
import { createInvoiceFromOrdersAction } from '~/app/(app)/actions/invoices'
import {
  createRestaurantAction,
  getRestaurantSettingsAction,
  updateRestaurantSettingsAction
} from '~/app/(app)/actions/restaurants'
import { db } from '~/db'
import { menuItemsTable, restaurantsTable, taxClassesTable } from '~/db/schema'
import {
  asUser,
  expectData,
  expectServerError,
  expectValidationError,
  Fixtures,
  restaurantSettingsInput
} from '../helpers'

const base = {
  name: 'Country Cafe',
  phone: '22345678',
  email: 'cafe@example.com',
  addressLine1: '1 Main St',
  addressLine2: '',
  city: 'City',
  state: '',
  timezone: 'UTC',
  gstin: '',
  pan: '',
  taxNumber: '',
  billingEmail: '',
  numberOfTables: 1,
  menuItems: []
}

describe('countries', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('currency and rounding defaults come from the country, never from the client', async () => {
    const owner = (await fx.workspace({ plan: 'pro' })).owner
    const cases = [
      {
        country: 'JP',
        postalCode: '100-0001',
        currency: 'JPY',
        taxRounding: 'invoice',
        roundingMode: 'down'
      },
      {
        country: 'KW',
        postalCode: '13001',
        currency: 'KWD',
        taxRounding: 'line',
        roundingMode: 'half_up'
      },
      {
        country: 'DE',
        postalCode: '10115',
        currency: 'EUR',
        taxRounding: 'invoice',
        roundingMode: 'half_up'
      }
    ] as const

    for (const c of cases) {
      const result = await asUser(owner, () =>
        createRestaurantAction({
          ...base,
          slug: `country-${c.country.toLowerCase()}-${Date.now()}`,
          country: c.country,
          postalCode: c.postalCode,
          // A client-supplied currency is not part of the schema and is dropped.
          currencyCode: 'INR'
        } as Parameters<typeof createRestaurantAction>[0])
      )
      expectData(result)
      fx.trackRestaurant(result.data.id)
      expect(result.data.currencyCode).toBe(c.currency)
      expect(result.data.taxRounding).toBe(c.taxRounding)
      expect(result.data.roundingMode).toBe(c.roundingMode)
      expect(result.data.country).toBe(c.country)
    }
  })

  test('display names and unknown codes are rejected', async () => {
    const owner = (await fx.workspace({ plan: 'pro' })).owner
    expectValidationError(
      await asUser(owner, () =>
        createRestaurantAction({
          ...base,
          slug: 'india-name',
          country: 'India',
          postalCode: '400001'
        } as Parameters<typeof createRestaurantAction>[0])
      )
    )
    expectValidationError(
      await asUser(owner, () =>
        createRestaurantAction({
          ...base,
          slug: 'zz-code',
          country: 'ZZ',
          postalCode: '12345'
        } as Parameters<typeof createRestaurantAction>[0])
      )
    )
  })

  test('India gets its GST class and required ids; the UK gets VAT 20% inclusive and an optional VAT number', async () => {
    const owner = (await fx.workspace({ plan: 'pro' })).owner

    const missingIds = await asUser(owner, () =>
      createRestaurantAction({
        ...base,
        slug: `in-missing-${Date.now()}`,
        country: 'IN',
        postalCode: '400001'
      })
    )
    expectValidationError(missingIds)

    const india = await asUser(owner, () =>
      createRestaurantAction({
        ...base,
        slug: `in-ok-${Date.now()}`,
        country: 'IN',
        postalCode: '400001',
        gstin: '27aabcu9603r1zm',
        pan: 'aabcu9603r'
      })
    )
    expectData(india)
    fx.trackRestaurant(india.data.id)
    expect(india.data.gstin).toBe('27AABCU9603R1ZM')
    expect(india.data.pan).toBe('AABCU9603R')
    const indiaClasses = await db.query.taxClassesTable.findMany({
      where: eq(taxClassesTable.restaurantId, india.data.id)
    })
    expect(indiaClasses.length).toBeGreaterThan(0)

    const uk = await asUser(owner, () =>
      createRestaurantAction({
        ...base,
        slug: `gb-ok-${Date.now()}`,
        country: 'GB',
        postalCode: 'sw1a 1aa',
        taxNumber: 'gb123456789',
        // Indian ids are not collected for the UK and are dropped.
        gstin: '27AABCU9603R1ZM',
        menuItems: [
          {
            name: 'Garden Salad',
            type: 'veg',
            category: { name: 'Starters' },
            price: '6.50'
          }
        ]
      })
    )
    expectData(uk)
    fx.trackRestaurant(uk.data.id)
    expect(uk.data.postalCode).toBe('SW1A 1AA')
    expect(uk.data.taxNumber).toBe('GB123456789')
    expect(uk.data.gstin).toBeNull()
    const ukClasses = await db.query.taxClassesTable.findMany({
      where: eq(taxClassesTable.restaurantId, uk.data.id),
      with: { rates: true }
    })
    expect(ukClasses).toHaveLength(2)
    const vat20 = ukClasses.find(c => c.name === 'VAT 20%')
    const zeroRate = ukClasses.find(c => c.name === 'Zero rate')
    expect(vat20?.isDefault).toBe(true)
    expect(vat20?.includedInPrice).toBe(true)
    expect(vat20?.rates).toHaveLength(1)
    expect(vat20?.rates[0]?.name).toBe('VAT')
    expect(vat20?.rates[0]?.rate).toMatch(/^20(\.0+)?$/)
    expect(zeroRate?.isDefault).toBe(false)
    expect(zeroRate?.includedInPrice).toBe(true)
    expect(zeroRate?.rates).toHaveLength(1)
    expect(zeroRate?.rates[0]?.name).toBe('VAT')
    expect(zeroRate?.rates[0]?.rate).toMatch(/^0(\.0+)?$/)
    const ukMenu = await db.query.menuItemsTable.findMany({
      where: eq(menuItemsTable.restaurantId, uk.data.id)
    })
    expect(ukMenu).toHaveLength(1)
    expect(ukMenu[0]?.isTaxable).toBe(true)
    expect(ukMenu[0]?.taxClassId).toBe(vat20?.id)

    const badVat = await asUser(owner, () =>
      createRestaurantAction({
        ...base,
        slug: `gb-bad-${Date.now()}`,
        country: 'GB',
        postalCode: 'SW1A 1AA',
        taxNumber: '123456789'
      })
    )
    expectValidationError(badVat)
  })

  test('the UAE stores an empty postal code and validates the TRN', async () => {
    const owner = (await fx.workspace({ plan: 'pro' })).owner
    const ae = await asUser(owner, () =>
      createRestaurantAction({
        ...base,
        slug: `ae-ok-${Date.now()}`,
        country: 'AE',
        postalCode: 'ignored',
        taxNumber: '100123456700003'
      })
    )
    expectData(ae)
    fx.trackRestaurant(ae.data.id)
    expect(ae.data.postalCode).toBe('')
    expect(ae.data.currencyCode).toBe('AED')

    expectValidationError(
      await asUser(owner, () =>
        createRestaurantAction({
          ...base,
          slug: `ae-bad-${Date.now()}`,
          country: 'AE',
          postalCode: '',
          taxNumber: '12345'
        })
      )
    )
  })

  test('initial menu prices must fit the derived currency', async () => {
    const owner = (await fx.workspace({ plan: 'pro' })).owner
    expectValidationError(
      await asUser(owner, () =>
        createRestaurantAction({
          ...base,
          slug: `jp-price-${Date.now()}`,
          country: 'JP',
          postalCode: '100-0001',
          menuItems: [
            {
              name: 'Vegetable Ramen',
              type: 'veg',
              category: { name: 'Bowls' },
              price: '100.5'
            }
          ]
        })
      )
    )
    const kw = await asUser(owner, () =>
      createRestaurantAction({
        ...base,
        slug: `kw-price-${Date.now()}`,
        country: 'KW',
        postalCode: '13001',
        menuItems: [
          {
            name: 'Hummus Plate',
            type: 'veg',
            category: { name: 'Mains' },
            price: '1.250'
          }
        ]
      })
    )
    expectData(kw)
    fx.trackRestaurant(kw.data.id)
  })

  test('settings re-validate against the stored country and accept rounding changes', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: {
        country: 'GB',
        currencyCode: 'GBP',
        postalCode: 'SW1A 1AA',
        gstin: null,
        pan: null,
        taxRounding: 'invoice',
        roundingMode: 'half_up'
      }
    })

    expectServerError(
      await asUser(ws.owner, () =>
        updateRestaurantSettingsAction(
          restaurantSettingsInput(ws.restaurant, { postalCode: '12345' })
        )
      ),
      'postcode'
    )

    const updated = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, {
          taxNumber: 'gb999999973',
          taxRounding: 'line',
          roundingMode: 'down'
        })
      )
    )
    expectData<NonNullable<(typeof updated)['data']>>(updated)
    expect(updated.data.taxNumber).toBe('GB999999973')
    expect(updated.data.taxRounding).toBe('line')
    expect(updated.data.roundingMode).toBe('down')
    expect(updated.data.country).toBe('GB')
    expect(updated.data.currencyCode).toBe('GBP')

    const settings = await asUser(ws.owner, () =>
      getRestaurantSettingsAction(ws.restaurant.id)
    )
    expectData(settings)
    expect(settings.data.restaurant.country).toBe('GB')
    expect(settings.data.restaurant.currencyCode).toBe('GBP')
    expect(settings.data.restaurant.taxNumber).toBe('GB999999973')
  })

  test('the tax number is snapshotted onto invoices', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: {
        country: 'GB',
        currencyCode: 'GBP',
        postalCode: 'SW1A 1AA',
        gstin: null,
        pan: null,
        taxNumber: 'GB123456789'
      }
    })
    const ops = await fx.ops(ws.restaurant, { menuPrice: '12.50' })
    const order = await fx.seedOrder(ws.restaurant, {
      menuItem: { id: ops.menuItem.id, name: ops.menuItem.name, price: '12.50' }
    })
    const inv = await asUser(ws.staff, () =>
      createInvoiceFromOrdersAction({
        restaurantId: ws.restaurant.id,
        salesOrderIds: [order.id],
        customer: { customerName: 'Guest' }
      })
    )
    expectData(inv)
    const row = await db.query.invoicesTable.findFirst({
      where: (table, { eq }) => eq(table.id, inv.data.id)
    })
    expect(row?.restaurantTaxNumber).toBe('GB123456789')
    expect(row?.restaurantCountry).toBe('GB')
    expect(row?.currencyCode).toBe('GBP')
  })

  test('the admin country filter labels codes with country names', async () => {
    const admin = await fx.platformUser('admin')
    await fx.workspace({ plan: 'pro', restaurant: { country: 'IN' } })
    const countries = await asUser(admin, () =>
      getDistinctCountries({ page: 1, limit: 50 })
    )
    expectData(countries)
    const india = countries.data.find(c => c.value === 'IN')
    expect(india?.label).toBe('India')
    const stored = await db.query.restaurantsTable.findFirst({
      where: eq(restaurantsTable.country, 'IN'),
      columns: { country: true }
    })
    expect(stored?.country).toBe('IN')
  })
})
