import 'server-only'

import { and, asc, eq, gt, isNull, lt, lte, or, sql } from 'drizzle-orm'
import { db, type DbTx } from '~/db'
import {
  plansTable,
  subscriptionsTable,
  userTrialCountsTable
} from '~/db/schema'
import { MAX_TRIALS_PER_USER } from '~/lib/constants'

const TRIAL_DAYS = 14

/** Matches the dated assignment that is effective at the supplied time. */
export function activePlanAssignmentWhere(at = new Date()) {
  return and(
    lte(subscriptionsTable.startedAt, at),
    or(isNull(subscriptionsTable.endsAt), gt(subscriptionsTable.endsAt, at))
  )
}

/**
 * Atomically take one trial slot for `userId` if they are under the cap.
 * Returns false when the user has already used every trial.
 */
async function claimTrialSlot(
  userId: string,
  client: DbTx | typeof db
): Promise<boolean> {
  const [row] = await client
    .insert(userTrialCountsTable)
    .values({ userId, trialCount: 1 })
    .onConflictDoUpdate({
      target: userTrialCountsTable.userId,
      set: {
        trialCount: sql`${userTrialCountsTable.trialCount} + 1`,
        updatedAt: new Date()
      },
      setWhere: lt(userTrialCountsTable.trialCount, MAX_TRIALS_PER_USER)
    })
    .returning({ trialCount: userTrialCountsTable.trialCount })

  return Boolean(row)
}

/**
 * Grants the configured trial plan as part of restaurant creation.
 *
 * No-ops when the restaurant already has an assignment, no trial plan is
 * configured, or the creating user has used every trial slot.
 */
export async function grantTrial(
  restaurantId: string,
  userId: string,
  client: DbTx | typeof db = db
): Promise<void> {
  const existing = await client.query.subscriptionsTable.findFirst({
    where: and(
      eq(subscriptionsTable.restaurantId, restaurantId),
      activePlanAssignmentWhere()
    ),
    columns: { id: true }
  })

  if (existing) return

  const trialPlan = await client.query.plansTable.findFirst({
    where: and(eq(plansTable.trial, true), eq(plansTable.isActive, true)),
    columns: { id: true },
    orderBy: [asc(plansTable.sortOrder), asc(plansTable.name)]
  })

  if (!trialPlan) {
    return
  }

  if (!(await claimTrialSlot(userId, client))) {
    return
  }

  const startedAt = new Date()
  const endsAt = new Date(
    startedAt.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000
  )

  await client.insert(subscriptionsTable).values({
    restaurantId,
    planId: trialPlan.id,
    startedAt,
    endsAt
  })
}
