import 'server-only'

import { and, asc, eq, gt, isNull, lte, or } from 'drizzle-orm'
import { db, type DbTx } from '~/db'
import { plansTable, subscriptionsTable } from '~/db/schema'

const TRIAL_DAYS = 14

/** Matches the dated assignment that is effective at the supplied time. */
export function activePlanAssignmentWhere(at = new Date()) {
  return and(
    lte(subscriptionsTable.startedAt, at),
    or(isNull(subscriptionsTable.endsAt), gt(subscriptionsTable.endsAt, at))
  )
}

/**
 * Grants the configured trial plan as part of restaurant creation.
 */
export async function grantTrial(
  restaurantId: string,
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
