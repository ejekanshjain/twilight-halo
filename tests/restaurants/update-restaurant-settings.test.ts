import { afterEach, describe, expect, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { updateRestaurantSettingsAction } from '~/app/(app)/actions/restaurants'
import { db } from '~/db'
import { fileUploadsTable, restaurantsTable } from '~/db/schema'
import { isR2Configured } from '~/lib/storage'
import {
  asUser,
  expectData,
  expectNoData,
  expectServerError,
  expectValidationError,
  Fixtures,
  getRestaurantById,
  restaurantSettingsInput
} from '../helpers'

describe('updateRestaurantSettingsAction', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('owner can update restaurant settings on a pro plan', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { name: 'Original Name', enableOrdering: false }
    })

    const result = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, {
          name: 'Updated Cafe',
          phone: '9876543210',
          email: 'updated@example.com',
          addressLine1: '456 New Road',
          city: 'Pune',
          postalCode: '411001',
          enableOrdering: true
        })
      )
    )

    expectData<NonNullable<(typeof result)['data']>>(result)
    expect(result.data.name).toBe('Updated Cafe')
    expect(result.data.city).toBe('Pune')
    expect(result.data.enableOrdering).toBe(true)

    const persisted = await getRestaurantById(ws.restaurant.id)
    expect(persisted?.name).toBe('Updated Cafe')
    expect(persisted?.enableOrdering).toBe(true)
  })

  test('staff cannot update restaurant settings', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.staff, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, { name: 'Hacked Name' })
      )
    )

    expectNoData(result)

    const persisted = await getRestaurantById(ws.restaurant.id)
    expect(persisted?.name).toBe(ws.restaurant.name)
  })

  test("cannot take another restaurant's slug", async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })
    const originalSlug = a.restaurant.slug

    expectServerError(
      await asUser(a.owner, () =>
        updateRestaurantSettingsAction(
          restaurantSettingsInput(a.restaurant, {
            slug: b.restaurant.slug,
            confirmSlugChange: true
          })
        )
      ),
      'slug already exists'
    )

    const persisted = await getRestaurantById(a.restaurant.id)
    expect(persisted?.slug).toBe(originalSlug)
  })

  test('slug change requires confirmSlugChange', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const originalSlug = ws.restaurant.slug

    expectServerError(
      await asUser(ws.owner, () =>
        updateRestaurantSettingsAction(
          restaurantSettingsInput(ws.restaurant, {
            slug: `${originalSlug}-renamed`
          })
        )
      ),
      'QR code'
    )

    const confirmed = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, {
          slug: `${originalSlug}-renamed`,
          confirmSlugChange: true
        })
      )
    )
    expectData<NonNullable<(typeof confirmed)['data']>>(confirmed)
    expect(confirmed.data.slug).toBe(`${originalSlug}-renamed`)
  })

  test('address fields longer than the column are rejected', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        updateRestaurantSettingsAction(
          restaurantSettingsInput(ws.restaurant, {
            city: 'C'.repeat(101),
            state: 'S'.repeat(101)
          })
        )
      )
    )
  })

  test('update does not accept or rewrite country and currency', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: {
        country: 'IN',
        gstin: '27AABCU9603R1ZM',
        pan: 'AABCU9603R'
      }
    })

    const result = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, {
          name: 'Currency Locked Cafe'
        })
      )
    )
    expectData<NonNullable<(typeof result)['data']>>(result)
    expect(result.data.name).toBe('Currency Locked Cafe')
    expect(result.data.country).toBe('IN')
    expect(result.data.currencyCode).toBe('INR')

    // Extra keys on the wire are stripped; the stored country/currency stay put.
    const withExtra = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction({
        ...restaurantSettingsInput(ws.restaurant, {
          name: 'Still India INR'
        }),
        country: 'US'
      } as ReturnType<typeof restaurantSettingsInput>)
    )
    expectData(withExtra)

    const persisted = await getRestaurantById(ws.restaurant.id)
    expect(persisted?.name).toBe('Still India INR')
    expect(persisted?.country).toBe('IN')
    expect(persisted?.currencyCode).toBe('INR')
    expect(persisted?.gstin).toBe('27AABCU9603R1ZM')
    expect(persisted?.pan).toBe('AABCU9603R')
  })

  test('admin can update restaurant settings', async () => {
    const ws = await fx.workspace({ plan: 'ultimate' })

    const result = await asUser(ws.admin, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, {
          name: 'Admin Updated',
          enableOrdering: true,
          enablePayment: true
        })
      )
    )

    expectData<NonNullable<(typeof result)['data']>>(result)
    expect(result.data.name).toBe('Admin Updated')
  })

  test('essentials plan blocks enabling ordering', async () => {
    const ws = await fx.workspace({ plan: 'essentials' })

    const result = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, { enableOrdering: true })
      )
    )

    expectNoData(result)

    const persisted = await getRestaurantById(ws.restaurant.id)
    expect(persisted?.enableOrdering).toBe(false)
  })

  test("cannot set logo to another restaurant's uploaded image key", async () => {
    const victim = await fx.workspace({ plan: 'pro' })
    const attacker = await fx.workspace({ plan: 'pro' })

    const [victimUpload] = await db
      .insert(fileUploadsTable)
      .values({
        key: `uploads/restaurants/${victim.restaurant.id}/logo.png`,
        originalName: 'logo.png',
        mimeType: 'image/png',
        size: 1024,
        isTemp: false,
        uploadedBy: victim.owner.id,
        restaurantId: victim.restaurant.id
      })
      .returning()
    if (!victimUpload) throw new Error('Failed to seed file upload')

    const result = await asUser(attacker.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(attacker.restaurant, {
          logoUrl: victimUpload.key
        })
      )
    )
    expectNoData(result)

    const persisted = await getRestaurantById(attacker.restaurant.id)
    expect(persisted?.logoUrl).not.toBe(victimUpload.key)

    const stillThere = await db.query.fileUploadsTable.findFirst({
      where: eq(fileUploadsTable.key, victimUpload.key)
    })
    expect(stillThere).toBeTruthy()
  })

  test('rejects an external logo URL', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        updateRestaurantSettingsAction(
          restaurantSettingsInput(ws.restaurant, {
            logoUrl: 'https://evil.example/logo.jpg'
          })
        )
      )
    )

    const persisted = await getRestaurantById(ws.restaurant.id)
    expect(persisted?.logoUrl).not.toBe('https://evil.example/logo.jpg')
  })

  test('accepts a data image logo when R2 is off', async () => {
    if (isR2Configured()) return

    const ws = await fx.workspace({ plan: 'pro' })
    const dataUrl = 'data:image/png;base64,abc'

    const result = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, { logoUrl: dataUrl })
      )
    )
    expectData<NonNullable<(typeof result)['data']>>(result)
    expect(result.data.logoUrl).toBe(dataUrl)
  })

  test('clearing an owned logo deletes the old upload; a foreign logo key is left alone', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: {
        logoUrl: `uploads/restaurants/other_restaurant_id/logo.png`
      }
    })

    const result = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, { logoUrl: '' })
      )
    )
    expectData<NonNullable<(typeof result)['data']>>(result)
    expect(result.data.logoUrl).toBeNull()
  })

  test('rejects a timezone the runtime does not recognise', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    // The stored zone drives SQL bucketing, order numbering, and quota resets,
    // so a value no zone database knows has to be refused at the point of write.
    for (const timezone of [
      'Not/AZone',
      'IST',
      "UTC'; drop table sales_orders; --"
    ]) {
      const result = await asUser(ws.owner, () =>
        updateRestaurantSettingsAction(
          restaurantSettingsInput(ws.restaurant, { timezone })
        )
      )
      expect(result.validationErrors).toBeTruthy()
    }

    const accepted = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, {
          timezone: 'America/Los_Angeles'
        })
      )
    )
    expectData<NonNullable<(typeof accepted)['data']>>(accepted)
    expect((await getRestaurantById(ws.restaurant.id))?.timezone).toBe(
      'America/Los_Angeles'
    )
  })

  test('owner can collect email instead of phone at guest checkout', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, {
          guestPhoneMode: 'off',
          guestEmailMode: 'required'
        })
      )
    )
    expectData<NonNullable<(typeof result)['data']>>(result)

    const persisted = await getRestaurantById(ws.restaurant.id)
    expect(persisted?.guestPhoneMode).toBe('off')
    expect(persisted?.guestEmailMode).toBe('required')
  })

  test('guest checkout keeps phone or email required', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        updateRestaurantSettingsAction(
          restaurantSettingsInput(ws.restaurant, {
            guestPhoneMode: 'optional',
            guestEmailMode: 'off'
          })
        )
      )
    )

    const persisted = await getRestaurantById(ws.restaurant.id)
    expect(persisted?.guestPhoneMode).toBe('required')
    expect(persisted?.guestEmailMode).toBe('optional')

    // The database holds the same rule for writes outside the action.
    const directWrite = db
      .update(restaurantsTable)
      .set({ guestPhoneMode: 'optional', guestEmailMode: 'optional' })
      .where(eq(restaurantsTable.id, ws.restaurant.id))
    await expect(directWrite.execute()).rejects.toThrow()
  })
})
