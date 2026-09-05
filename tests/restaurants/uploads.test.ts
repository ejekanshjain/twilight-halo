import { afterEach, describe, expect, test } from 'bun:test'
import { generateUploadUrlAction } from '~/app/actions/uploads'
import { isR2Configured } from '~/lib/storage'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  Fixtures
} from '../helpers'

describe('file uploads', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('authenticated member can request upload url (base64 or r2 mode)', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.staff, () =>
      generateUploadUrlAction({
        filename: 'logo.png',
        mimeType: 'image/png',
        size: 1024,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(result)
    expect(result.data!.mode === 'base64' || result.data!.mode === 'r2').toBe(
      true
    )
    if (result.data!.mode === 'r2') {
      expect(result.data!.uploadUrl).toBeTruthy()
      expect(result.data!.key).toBeTruthy()
    }
  })

  test('outsider cannot request an upload for another restaurant', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const outsider = await fx.workspace({ plan: 'pro' })

    const result = await asUser(outsider.owner, () =>
      generateUploadUrlAction({
        filename: 'x.png',
        mimeType: 'image/png',
        size: 100,
        restaurantId: ws.restaurant.id
      })
    )

    // Membership is checked before the base64 short-circuit and the R2 path.
    // Without that order, unconfigured R2 would return { mode: 'base64' } to
    // any authenticated user for any restaurantId (M-10).
    expectServerError(result, 'access')
  })

  test('member still gets base64 mode when R2 is unconfigured', async () => {
    if (isR2Configured()) return

    const ws = await fx.workspace({ plan: 'pro' })
    const result = await asUser(ws.owner, () =>
      generateUploadUrlAction({
        filename: 'logo.png',
        mimeType: 'image/png',
        size: 1024,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(result)
    expect(result.data!.mode).toBe('base64')
  })

  test('anonymous cannot generate upload urls', async () => {
    expectServerError(
      await asAnonymous(() =>
        generateUploadUrlAction({
          filename: 'x.png',
          mimeType: 'image/png',
          size: 100,
          restaurantId: 'restaurant_does_not_matter'
        })
      ),
      'Unauthorized'
    )
  })

  test('restaurantId is required, and membership is always checked', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const outsider = await fx.workspace({ plan: 'pro' })

    const missingRestaurantId = await asUser(ws.staff, () =>
      generateUploadUrlAction({
        filename: 'x.png',
        mimeType: 'image/png',
        size: 100
        // restaurantId omitted, simulating a client that skips the field
      } as unknown as Parameters<typeof generateUploadUrlAction>[0])
    )
    expect(
      missingRestaurantId?.validationErrors || missingRestaurantId?.serverError
    ).toBeTruthy()

    expectServerError(
      await asUser(outsider.owner, () =>
        generateUploadUrlAction({
          filename: 'x.png',
          mimeType: 'image/png',
          size: 100,
          restaurantId: ws.restaurant.id
        })
      ),
      'access'
    )
  })

  test('mimeType outside the image allowlist is rejected', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.staff, () =>
      generateUploadUrlAction({
        filename: 'x.html',
        mimeType: 'text/html',
        size: 100,
        restaurantId: ws.restaurant.id
      } as unknown as Parameters<typeof generateUploadUrlAction>[0])
    )
    expect(result?.validationErrors || result?.serverError).toBeTruthy()
  })

  test('object key extension is derived from the MIME type, not the filename', async () => {
    if (!isR2Configured()) return

    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.staff, () =>
      generateUploadUrlAction({
        filename: 'evil.html',
        mimeType: 'image/png',
        size: 100,
        restaurantId: ws.restaurant.id
      })
    )
    expectData(result)
    if (result.data!.mode === 'r2') {
      expect(result.data!.key.endsWith('.png')).toBe(true)
      expect(result.data!.key).not.toContain('.html')
    }
  })
})
