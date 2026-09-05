import { afterEach, describe, expect, test } from 'bun:test'
import {
  generateThemeFromPromptAction,
  getRestaurantSettingsAction,
  updateRestaurantSettingsAction,
  updateRestaurantThemeAction
} from '~/app/(app)/actions/restaurants'
import { db } from '~/db'
import { restaurantThemeGenerationCountsTable } from '~/db/schema'
import { MAX_THEME_GENERATIONS_PER_DAY } from '~/lib/constants'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  Fixtures,
  restaurantSettingsInput
} from '../helpers'

describe('theme & settings', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('member can get restaurant settings with plan flags', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const settings = await asUser(ws.staff, () =>
      getRestaurantSettingsAction(ws.restaurant.id)
    )
    expectData(settings)
    expect(settings.data.restaurant.id).toBe(ws.restaurant.id)
    expect(settings.data.plan?.enableOrdering).toBe(true)
    expect(settings.data.plan?.enableInvoicing).toBe(true)
  })

  test('outsider cannot get restaurant settings', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(other.owner, () =>
        getRestaurantSettingsAction(ws.restaurant.id)
      )
    )
  })

  test('owner can update theme colors', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const result = await asUser(ws.owner, () =>
      updateRestaurantThemeAction({
        restaurantId: ws.restaurant.id,
        theme: {
          light: { primary: '#ff0000', background: '#ffffff' },
          dark: { primary: '#cc0000', background: '#111111' },
          radius: 0.5
        }
      })
    )
    expectData<NonNullable<(typeof result)['data']>>(result)
    expect(result.data.theme?.light?.primary).toBe('#ff0000')
  })

  test('empty colour strings fail validation; omitted keys succeed as defaults', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const emptyString = await asUser(ws.owner, () =>
      updateRestaurantThemeAction({
        restaurantId: ws.restaurant.id,
        theme: {
          light: { primary: '' },
          dark: {}
        }
      })
    )
    expect(emptyString?.validationErrors).toBeTruthy()

    const omitKey = await asUser(ws.owner, () =>
      updateRestaurantThemeAction({
        restaurantId: ws.restaurant.id,
        theme: {
          light: { background: '#ffffff' },
          dark: {}
        }
      })
    )
    expectData<NonNullable<(typeof omitKey)['data']>>(omitKey)
    expect(omitKey.data.theme?.light?.background).toBe('#ffffff')
    expect(omitKey.data.theme?.light?.primary).toBeUndefined()
  })

  test('staff cannot update theme', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.staff, () =>
        updateRestaurantThemeAction({
          restaurantId: ws.restaurant.id,
          theme: {
            light: { primary: '#0000ff' },
            dark: { primary: '#0000aa' }
          }
        })
      )
    )
  })

  test('saving a theme requires the enableTheme plan flag', async () => {
    const ws = await fx.workspace({ plan: 'essentials' })
    // essentials has enableTheme: false

    expectServerError(
      await asUser(ws.owner, () =>
        updateRestaurantThemeAction({
          restaurantId: ws.restaurant.id,
          theme: {
            light: { primary: '#ff0000' },
            dark: { primary: '#cc0000' }
          }
        })
      )
    )
  })

  test('a downgrade blocks further theme saves', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    await fx.updatePlan(ws.plan.id, { enableTheme: false })

    expectServerError(
      await asUser(ws.owner, () =>
        updateRestaurantThemeAction({
          restaurantId: ws.restaurant.id,
          theme: {
            light: { primary: '#00ff00' },
            dark: { primary: '#00aa00' }
          }
        })
      )
    )
  })

  test('AI theme generation requires enableTheme plan flag', async () => {
    const ws = await fx.workspace({ plan: 'essentials' })
    // essentials has enableTheme: false

    expectServerError(
      await asUser(ws.owner, () =>
        generateThemeFromPromptAction({
          restaurantId: ws.restaurant.id,
          prompt: 'warm Italian trattoria with terracotta tones'
        })
      )
    )
  })

  test('owner can toggle ordering when plan allows', async () => {
    const ws = await fx.workspace({
      plan: 'pro',
      restaurant: { enableOrdering: false }
    })

    const on = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(ws.restaurant, { enableOrdering: true })
      )
    )
    expectData<NonNullable<(typeof on)['data']>>(on)
    expect(on.data.enableOrdering).toBe(true)

    const off = await asUser(ws.owner, () =>
      updateRestaurantSettingsAction(
        restaurantSettingsInput(
          { ...ws.restaurant, enableOrdering: true },
          { enableOrdering: false }
        )
      )
    )
    expectData<NonNullable<(typeof off)['data']>>(off)
    expect(off.data.enableOrdering).toBe(false)
  })
})

describe('settings security (outsider, staff RBAC)', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('outsider and staff cannot update settings or theme', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const outsider = await fx.workspace({ plan: 'pro' })

    expect(
      (
        await asUser(outsider.owner, () =>
          updateRestaurantSettingsAction(restaurantSettingsInput(ws.restaurant))
        )
      )?.data ?? null
    ).toBeNull()

    expect(
      (
        await asUser(ws.staff, () =>
          updateRestaurantSettingsAction(
            restaurantSettingsInput(ws.restaurant, { name: 'Nope' })
          )
        )
      )?.data ?? null
    ).toBeNull()

    expectServerError(
      await asUser(outsider.owner, () =>
        updateRestaurantThemeAction({
          restaurantId: ws.restaurant.id,
          theme: {
            light: { primary: '#ff0000' },
            dark: { primary: '#cc0000' }
          }
        })
      )
    )
  })
})

describe('theme generation access', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('staff and outsider cannot generate an AI theme', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const outsider = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.staff, () =>
        generateThemeFromPromptAction({
          restaurantId: ws.restaurant.id,
          prompt: 'warm wood and copper accents'
        })
      )
    )
    expectServerError(
      await asUser(outsider.owner, () =>
        generateThemeFromPromptAction({
          restaurantId: ws.restaurant.id,
          prompt: 'steal their brand'
        })
      )
    )
    expectServerError(
      await asAnonymous(() =>
        generateThemeFromPromptAction({
          restaurantId: ws.restaurant.id,
          prompt: 'anonymous'
        })
      ),
      'Unauthorized'
    )
  })

  test('blocks AI theme generation once the restaurant hits the daily cap', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await db.insert(restaurantThemeGenerationCountsTable).values({
      restaurantId: ws.restaurant.id,
      generationCount: MAX_THEME_GENERATIONS_PER_DAY,
      windowStartedAt: new Date()
    })

    expectServerError(
      await asUser(ws.owner, () =>
        generateThemeFromPromptAction({
          restaurantId: ws.restaurant.id,
          prompt: 'warm wood and copper accents'
        })
      ),
      'theme generations'
    )
  })
})
