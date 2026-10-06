import 'server-only'

import { eq, sql } from 'drizzle-orm'
import { db } from '~/db'
import {
  restaurantInvitationSendCountsTable,
  userInvitationInviteCountsTable
} from '~/db/schema'
import {
  INVITATION_DAILY_WINDOW_MS,
  INVITATION_HOURLY_WINDOW_MS,
  INVITATION_RESEND_COOLDOWN_MINUTES,
  INVITATION_RESEND_COOLDOWN_MS,
  MAX_INVITATION_RESENDS_PER_RESTAURANT_PER_HOUR,
  MAX_INVITATIONS_PER_RESTAURANT_PER_HOUR,
  MAX_INVITATIONS_PER_USER_PER_DAY
} from '~/lib/constants'
import { AppError, AppErrorCode } from '~/lib/errors'
import { getRestaurantPlanCached, planRequired } from '~/lib/plan-limits'

function rollingWindow(windowMs: number, now = new Date()) {
  return {
    now,
    nowIso: now.toISOString(),
    cutoffIso: new Date(now.getTime() - windowMs).toISOString()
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

function retryInMessage(
  windowStartedAt: Date | undefined,
  windowMs: number,
  now: Date
) {
  const remainingMs = windowStartedAt
    ? windowStartedAt.getTime() + windowMs - now.getTime()
    : windowMs
  return `Try again in ${formatWait(remainingMs)}.`
}

/**
 * Trial restaurants cannot send or resend invitations. Paid plans only.
 */
export async function assertPaidPlanForInvitations(restaurantId: string) {
  const plan = await getRestaurantPlanCached(restaurantId)
  planRequired(plan)
  if (plan.trial) {
    throw new AppError(
      AppErrorCode.FEATURE_NOT_INCLUDED,
      'Inviting teammates is not included on a trial. Open a support ticket to move to a paid plan.',
      { feature: 'invitations' }
    )
  }
  return plan
}

/**
 * Take one new-invitation slot for the restaurant's rolling hourly cap.
 */
export async function claimRestaurantInvitationSlot(restaurantId: string) {
  const { now, nowIso, cutoffIso } = rollingWindow(INVITATION_HOURLY_WINDOW_MS)
  const table = restaurantInvitationSendCountsTable

  const [row] = await db
    .insert(table)
    .values({
      restaurantId,
      inviteCount: 1,
      resendCount: 0,
      windowStartedAt: now
    })
    .onConflictDoUpdate({
      target: table.restaurantId,
      set: {
        inviteCount: sql`case when ${table.windowStartedAt} <= ${cutoffIso} then 1 else ${table.inviteCount} + 1 end`,
        resendCount: sql`case when ${table.windowStartedAt} <= ${cutoffIso} then 0 else ${table.resendCount} end`,
        windowStartedAt: sql`case when ${table.windowStartedAt} <= ${cutoffIso} then ${nowIso} else ${table.windowStartedAt} end`,
        updatedAt: now
      },
      setWhere: sql`${table.windowStartedAt} <= ${cutoffIso} or ${table.inviteCount} < ${MAX_INVITATIONS_PER_RESTAURANT_PER_HOUR}`
    })
    .returning({ inviteCount: table.inviteCount })

  if (!row) {
    const current =
      await db.query.restaurantInvitationSendCountsTable.findFirst({
        where: eq(table.restaurantId, restaurantId),
        columns: { windowStartedAt: true }
      })
    throw new AppError(
      AppErrorCode.QUOTA_EXCEEDED,
      `This restaurant can send ${MAX_INVITATIONS_PER_RESTAURANT_PER_HOUR} invitations per hour. ${retryInMessage(current?.windowStartedAt, INVITATION_HOURLY_WINDOW_MS, now)}`,
      {
        resource: 'invitation_sends',
        limit: MAX_INVITATIONS_PER_RESTAURANT_PER_HOUR
      }
    )
  }
}

/**
 * Take one resend slot for the restaurant's rolling hourly cap.
 */
export async function claimRestaurantInvitationResendSlot(
  restaurantId: string
) {
  const { now, nowIso, cutoffIso } = rollingWindow(INVITATION_HOURLY_WINDOW_MS)
  const table = restaurantInvitationSendCountsTable

  const [row] = await db
    .insert(table)
    .values({
      restaurantId,
      inviteCount: 0,
      resendCount: 1,
      windowStartedAt: now
    })
    .onConflictDoUpdate({
      target: table.restaurantId,
      set: {
        resendCount: sql`case when ${table.windowStartedAt} <= ${cutoffIso} then 1 else ${table.resendCount} + 1 end`,
        inviteCount: sql`case when ${table.windowStartedAt} <= ${cutoffIso} then 0 else ${table.inviteCount} end`,
        windowStartedAt: sql`case when ${table.windowStartedAt} <= ${cutoffIso} then ${nowIso} else ${table.windowStartedAt} end`,
        updatedAt: now
      },
      setWhere: sql`${table.windowStartedAt} <= ${cutoffIso} or ${table.resendCount} < ${MAX_INVITATION_RESENDS_PER_RESTAURANT_PER_HOUR}`
    })
    .returning({ resendCount: table.resendCount })

  if (!row) {
    const current =
      await db.query.restaurantInvitationSendCountsTable.findFirst({
        where: eq(table.restaurantId, restaurantId),
        columns: { windowStartedAt: true }
      })
    throw new AppError(
      AppErrorCode.QUOTA_EXCEEDED,
      `This restaurant can resend ${MAX_INVITATION_RESENDS_PER_RESTAURANT_PER_HOUR} invitations per hour. ${retryInMessage(current?.windowStartedAt, INVITATION_HOURLY_WINDOW_MS, now)}`,
      {
        resource: 'invitation_resends',
        limit: MAX_INVITATION_RESENDS_PER_RESTAURANT_PER_HOUR
      }
    )
  }
}

/**
 * Take one new-invitation slot for the account's rolling daily cap.
 */
export async function claimUserInvitationSlot(userId: string) {
  const { now, nowIso, cutoffIso } = rollingWindow(INVITATION_DAILY_WINDOW_MS)
  const table = userInvitationInviteCountsTable

  const [row] = await db
    .insert(table)
    .values({
      userId,
      inviteCount: 1,
      windowStartedAt: now
    })
    .onConflictDoUpdate({
      target: table.userId,
      set: {
        inviteCount: sql`case when ${table.windowStartedAt} <= ${cutoffIso} then 1 else ${table.inviteCount} + 1 end`,
        windowStartedAt: sql`case when ${table.windowStartedAt} <= ${cutoffIso} then ${nowIso} else ${table.windowStartedAt} end`,
        updatedAt: now
      },
      setWhere: sql`${table.windowStartedAt} <= ${cutoffIso} or ${table.inviteCount} < ${MAX_INVITATIONS_PER_USER_PER_DAY}`
    })
    .returning({ inviteCount: table.inviteCount })

  if (!row) {
    const current = await db.query.userInvitationInviteCountsTable.findFirst({
      where: eq(table.userId, userId),
      columns: { windowStartedAt: true }
    })
    throw new AppError(
      AppErrorCode.QUOTA_EXCEEDED,
      `You can send ${MAX_INVITATIONS_PER_USER_PER_DAY} invitations per day. ${retryInMessage(current?.windowStartedAt, INVITATION_DAILY_WINDOW_MS, now)}`,
      {
        resource: 'user_invitation_sends',
        limit: MAX_INVITATIONS_PER_USER_PER_DAY
      }
    )
  }
}

/**
 * Block resending the same invitation until the cooldown after the last send.
 * Uses `updatedAt`, which invitation create and resend both refresh.
 */
export function assertInvitationResendCooldown(
  lastSentAt: Date,
  now = new Date()
) {
  const elapsed = now.getTime() - lastSentAt.getTime()
  if (elapsed < INVITATION_RESEND_COOLDOWN_MS) {
    const remaining = INVITATION_RESEND_COOLDOWN_MS - elapsed
    throw new AppError(
      AppErrorCode.QUOTA_EXCEEDED,
      `Wait ${INVITATION_RESEND_COOLDOWN_MINUTES} minutes before resending this invitation. Try again in ${formatWait(remaining)}.`,
      {
        resource: 'invitation_resend_cooldown',
        limit: INVITATION_RESEND_COOLDOWN_MINUTES
      }
    )
  }
}
