import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { eq } from 'drizzle-orm'
import { db } from '~/db'
import {
  restaurantThemeGenerationCountsTable,
  userMenuImportCountsTable
} from '~/db/schema'
import {
  claimMenuImportSlot,
  claimThemeGenerationSlot
} from '~/lib/ai-daily-limits'
import {
  AI_DAILY_WINDOW_HOURS,
  AI_DAILY_WINDOW_MS,
  MAX_MENU_IMPORTS_PER_DAY,
  MAX_THEME_GENERATIONS_PER_DAY
} from '~/lib/constants'
import { Fixtures } from '../helpers'

const NOW = new Date('2026-06-15T12:00:00.000Z')

async function themeCount(restaurantId: string) {
  const row = await db.query.restaurantThemeGenerationCountsTable.findFirst({
    where: eq(restaurantThemeGenerationCountsTable.restaurantId, restaurantId),
    columns: { generationCount: true, windowStartedAt: true }
  })
  return row
}

async function importCount(userId: string) {
  const row = await db.query.userMenuImportCountsTable.findFirst({
    where: eq(userMenuImportCountsTable.userId, userId),
    columns: { importCount: true, windowStartedAt: true }
  })
  return row
}

describe('AI daily limits', () => {
  const fx = new Fixtures()
  afterEach(() => {
    setSystemTime()
    return fx.cleanup()
  })

  test('theme generation allows up to the daily cap then blocks', async () => {
    setSystemTime(NOW)
    const ws = await fx.workspace({ plan: 'pro' })

    for (let i = 0; i < MAX_THEME_GENERATIONS_PER_DAY; i++) {
      await claimThemeGenerationSlot(ws.restaurant.id)
    }

    expect(await themeCount(ws.restaurant.id)).toMatchObject({
      generationCount: MAX_THEME_GENERATIONS_PER_DAY
    })

    expect(claimThemeGenerationSlot(ws.restaurant.id)).rejects.toThrow(
      `${MAX_THEME_GENERATIONS_PER_DAY} AI theme generations. Try again in ${AI_DAILY_WINDOW_HOURS} hours.`
    )
    expect((await themeCount(ws.restaurant.id))?.generationCount).toBe(
      MAX_THEME_GENERATIONS_PER_DAY
    )
  })

  test('theme generation resets after the rolling window', async () => {
    setSystemTime(NOW)
    const ws = await fx.workspace({ plan: 'pro' })
    await db.insert(restaurantThemeGenerationCountsTable).values({
      restaurantId: ws.restaurant.id,
      generationCount: MAX_THEME_GENERATIONS_PER_DAY,
      windowStartedAt: NOW
    })

    setSystemTime(new Date(NOW.getTime() + AI_DAILY_WINDOW_MS + 1))
    await claimThemeGenerationSlot(ws.restaurant.id)

    expect(await themeCount(ws.restaurant.id)).toMatchObject({
      generationCount: 1
    })
  })

  test('theme generation caps are per restaurant', async () => {
    setSystemTime(NOW)
    const first = await fx.workspace({ plan: 'pro' })
    const second = await fx.workspace({ plan: 'pro' })
    await db.insert(restaurantThemeGenerationCountsTable).values({
      restaurantId: first.restaurant.id,
      generationCount: MAX_THEME_GENERATIONS_PER_DAY,
      windowStartedAt: NOW
    })

    await claimThemeGenerationSlot(second.restaurant.id)

    expect(claimThemeGenerationSlot(first.restaurant.id)).rejects.toThrow(
      'theme generations'
    )
    expect((await themeCount(second.restaurant.id))?.generationCount).toBe(1)
  })

  test('menu import allows up to the daily cap then blocks', async () => {
    setSystemTime(NOW)
    const ws = await fx.workspace({ plan: 'pro' })

    for (let i = 0; i < MAX_MENU_IMPORTS_PER_DAY; i++) {
      await claimMenuImportSlot(ws.owner.id)
    }

    expect((await importCount(ws.owner.id))?.importCount).toBe(
      MAX_MENU_IMPORTS_PER_DAY
    )
    expect(claimMenuImportSlot(ws.owner.id)).rejects.toThrow(
      `${MAX_MENU_IMPORTS_PER_DAY} menu photo imports. Try again in ${AI_DAILY_WINDOW_HOURS} hours.`
    )
  })

  test('menu import resets after the rolling window', async () => {
    setSystemTime(NOW)
    const ws = await fx.workspace({ plan: 'pro' })
    await db.insert(userMenuImportCountsTable).values({
      userId: ws.owner.id,
      importCount: MAX_MENU_IMPORTS_PER_DAY,
      windowStartedAt: NOW
    })

    setSystemTime(new Date(NOW.getTime() + AI_DAILY_WINDOW_MS + 1))
    await claimMenuImportSlot(ws.owner.id)

    expect((await importCount(ws.owner.id))?.importCount).toBe(1)
  })

  test('menu import caps are per user', async () => {
    setSystemTime(NOW)
    const first = await fx.workspace({ plan: 'pro' })
    const second = await fx.workspace({ plan: 'pro' })
    await db.insert(userMenuImportCountsTable).values({
      userId: first.owner.id,
      importCount: MAX_MENU_IMPORTS_PER_DAY,
      windowStartedAt: NOW
    })

    await claimMenuImportSlot(second.owner.id)

    expect(claimMenuImportSlot(first.owner.id)).rejects.toThrow('menu photo')
    expect((await importCount(second.owner.id))?.importCount).toBe(1)
  })

  test('names hours and minutes until the window resets', async () => {
    setSystemTime(NOW)
    const ws = await fx.workspace({ plan: 'pro' })
    const elapsed = 22 * 60 * 60 * 1000 + 30 * 60 * 1000
    await db.insert(restaurantThemeGenerationCountsTable).values({
      restaurantId: ws.restaurant.id,
      generationCount: MAX_THEME_GENERATIONS_PER_DAY,
      windowStartedAt: new Date(NOW.getTime() - elapsed)
    })

    expect(claimThemeGenerationSlot(ws.restaurant.id)).rejects.toThrow(
      'Try again in 1 hour 30 minutes.'
    )
  })
})
