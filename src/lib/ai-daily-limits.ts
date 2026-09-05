import 'server-only'

import { eq, sql } from 'drizzle-orm'
import { db } from '~/db'
import {
  restaurantThemeGenerationCountsTable,
  userMenuImportCountsTable
} from '~/db/schema'
import {
  AI_DAILY_WINDOW_MS,
  MAX_MENU_IMPORTS_PER_DAY,
  MAX_THEME_GENERATIONS_PER_DAY
} from '~/lib/constants'
import { AppError, AppErrorCode } from '~/lib/errors'

function dailyWindow(now = new Date()) {
  return {
    now,
    nowIso: now.toISOString(),
    cutoffIso: new Date(now.getTime() - AI_DAILY_WINDOW_MS).toISOString()
  }
}

/** Hours and minutes until `ms` elapses, never below 1 minute. */
function formatWait(ms: number) {
  const totalMinutes = Math.max(1, Math.ceil(ms / 60_000))
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  const hourPart = hours === 0 ? '' : `${hours} hour${hours === 1 ? '' : 's'}`
  const minutePart =
    minutes === 0 ? '' : `${minutes} minute${minutes === 1 ? '' : 's'}`
  if (hourPart && minutePart) return `${hourPart} ${minutePart}`
  return hourPart || minutePart
}

function retryInMessage(windowStartedAt: Date | undefined, now: Date) {
  const remainingMs = windowStartedAt
    ? windowStartedAt.getTime() + AI_DAILY_WINDOW_MS - now.getTime()
    : AI_DAILY_WINDOW_MS
  return `Try again in ${formatWait(remainingMs)}.`
}

/**
 * Take one AI theme-generation slot for the restaurant, or throw if the
 * rolling 24-hour cap is already used.
 */
export async function claimThemeGenerationSlot(restaurantId: string) {
  const { now, nowIso, cutoffIso } = dailyWindow()
  const table = restaurantThemeGenerationCountsTable

  const [row] = await db
    .insert(table)
    .values({
      restaurantId,
      generationCount: 1,
      windowStartedAt: now
    })
    .onConflictDoUpdate({
      target: table.restaurantId,
      set: {
        generationCount: sql`case when ${table.windowStartedAt} <= ${cutoffIso} then 1 else ${table.generationCount} + 1 end`,
        windowStartedAt: sql`case when ${table.windowStartedAt} <= ${cutoffIso} then ${nowIso} else ${table.windowStartedAt} end`,
        updatedAt: now
      },
      setWhere: sql`${table.windowStartedAt} <= ${cutoffIso} or ${table.generationCount} < ${MAX_THEME_GENERATIONS_PER_DAY}`
    })
    .returning({ generationCount: table.generationCount })

  if (!row) {
    const current =
      await db.query.restaurantThemeGenerationCountsTable.findFirst({
        where: eq(table.restaurantId, restaurantId),
        columns: { windowStartedAt: true }
      })
    throw new AppError(
      AppErrorCode.QUOTA_EXCEEDED,
      `This restaurant has used its ${MAX_THEME_GENERATIONS_PER_DAY} AI theme generations. ${retryInMessage(current?.windowStartedAt, now)}`,
      { resource: 'theme_generations', limit: MAX_THEME_GENERATIONS_PER_DAY }
    )
  }
}

/**
 * Take one menu photo-import slot for the user, or throw if the rolling
 * 24-hour cap is already used.
 */
export async function claimMenuImportSlot(userId: string) {
  const { now, nowIso, cutoffIso } = dailyWindow()
  const table = userMenuImportCountsTable

  const [row] = await db
    .insert(table)
    .values({
      userId,
      importCount: 1,
      windowStartedAt: now
    })
    .onConflictDoUpdate({
      target: table.userId,
      set: {
        importCount: sql`case when ${table.windowStartedAt} <= ${cutoffIso} then 1 else ${table.importCount} + 1 end`,
        windowStartedAt: sql`case when ${table.windowStartedAt} <= ${cutoffIso} then ${nowIso} else ${table.windowStartedAt} end`,
        updatedAt: now
      },
      setWhere: sql`${table.windowStartedAt} <= ${cutoffIso} or ${table.importCount} < ${MAX_MENU_IMPORTS_PER_DAY}`
    })
    .returning({ importCount: table.importCount })

  if (!row) {
    const current = await db.query.userMenuImportCountsTable.findFirst({
      where: eq(table.userId, userId),
      columns: { windowStartedAt: true }
    })
    throw new AppError(
      AppErrorCode.QUOTA_EXCEEDED,
      `You have used your ${MAX_MENU_IMPORTS_PER_DAY} menu photo imports. ${retryInMessage(current?.windowStartedAt, now)}`,
      { resource: 'menu_imports', limit: MAX_MENU_IMPORTS_PER_DAY }
    )
  }
}
