import { afterEach, describe, expect, test } from 'bun:test'
import { and, eq } from 'drizzle-orm'
import { db } from '~/db'
import { subscriptionsTable, userTrialCountsTable } from '~/db/schema'
import { MAX_TRIALS_PER_USER } from '~/lib/constants'
import { activePlanAssignmentWhere, grantTrial } from '~/lib/plan-assignments'
import { Fixtures } from '../helpers'

async function trialCountFor(userId: string) {
  const row = await db.query.userTrialCountsTable.findFirst({
    where: eq(userTrialCountsTable.userId, userId),
    columns: { trialCount: true }
  })
  return row?.trialCount ?? 0
}

async function subscriptionCountFor(restaurantId: string) {
  const rows = await db
    .select({ id: subscriptionsTable.id })
    .from(subscriptionsTable)
    .where(eq(subscriptionsTable.restaurantId, restaurantId))
  return rows.length
}

describe('activePlanAssignmentWhere', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('treats assignment ranges as half-open instants', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const startedAt = new Date('2026-01-01T00:00:00.000Z')
    const endsAt = new Date('2026-01-10T00:00:00.000Z')

    await db
      .update(subscriptionsTable)
      .set({ startedAt, endsAt })
      .where(eq(subscriptionsTable.restaurantId, ws.restaurant.id))

    const assignmentAt = (at: Date) =>
      db.query.subscriptionsTable.findFirst({
        where: and(
          eq(subscriptionsTable.restaurantId, ws.restaurant.id),
          activePlanAssignmentWhere(at)
        ),
        columns: { id: true }
      })

    expect(
      await assignmentAt(new Date(startedAt.getTime() - 1))
    ).toBeUndefined()
    expect(await assignmentAt(startedAt)).toBeDefined()
    expect(await assignmentAt(new Date(endsAt.getTime() - 1))).toBeDefined()
    expect(await assignmentAt(endsAt)).toBeUndefined()
  })

  test('keeps an open-ended assignment active after its start', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const startedAt = new Date('2026-01-01T00:00:00.000Z')

    await db
      .update(subscriptionsTable)
      .set({ startedAt, endsAt: null })
      .where(eq(subscriptionsTable.restaurantId, ws.restaurant.id))

    const assignment = await db.query.subscriptionsTable.findFirst({
      where: and(
        eq(subscriptionsTable.restaurantId, ws.restaurant.id),
        activePlanAssignmentWhere(new Date('2099-01-01T00:00:00.000Z'))
      ),
      columns: { id: true }
    })

    expect(assignment).toBeDefined()
  })
})

describe('grantTrial', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('assigns the trial plan and increments the user count', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await db
      .delete(subscriptionsTable)
      .where(eq(subscriptionsTable.restaurantId, ws.restaurant.id))
    await fx.updatePlan(ws.plan.id, { trial: true })

    await grantTrial(ws.restaurant.id, ws.owner.id)

    expect(await subscriptionCountFor(ws.restaurant.id)).toBe(1)
    expect(await trialCountFor(ws.owner.id)).toBe(1)
  })

  test('does not consume a trial slot when the restaurant already has a plan', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { trial: true })

    await grantTrial(ws.restaurant.id, ws.owner.id)

    expect(await subscriptionCountFor(ws.restaurant.id)).toBe(1)
    expect(await trialCountFor(ws.owner.id)).toBe(0)
  })

  test('does not consume a trial slot when no trial plan exists', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await db
      .delete(subscriptionsTable)
      .where(eq(subscriptionsTable.restaurantId, ws.restaurant.id))

    await grantTrial(ws.restaurant.id, ws.owner.id)

    expect(await subscriptionCountFor(ws.restaurant.id)).toBe(0)
    expect(await trialCountFor(ws.owner.id)).toBe(0)
  })

  test('skips assignment once the user has used every trial', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await db
      .delete(subscriptionsTable)
      .where(eq(subscriptionsTable.restaurantId, ws.restaurant.id))
    await fx.updatePlan(ws.plan.id, { trial: true })
    await db.insert(userTrialCountsTable).values({
      userId: ws.owner.id,
      trialCount: MAX_TRIALS_PER_USER
    })

    await grantTrial(ws.restaurant.id, ws.owner.id)

    expect(await subscriptionCountFor(ws.restaurant.id)).toBe(0)
    expect(await trialCountFor(ws.owner.id)).toBe(MAX_TRIALS_PER_USER)
  })

  test('counts trials per user, not across the platform', async () => {
    const first = await fx.workspace({ plan: 'pro' })
    const second = await fx.workspace({ plan: 'pro' })
    await db
      .delete(subscriptionsTable)
      .where(eq(subscriptionsTable.restaurantId, first.restaurant.id))
    await db
      .delete(subscriptionsTable)
      .where(eq(subscriptionsTable.restaurantId, second.restaurant.id))
    await db.insert(userTrialCountsTable).values({
      userId: first.owner.id,
      trialCount: MAX_TRIALS_PER_USER
    })
    await fx.updatePlan(second.plan.id, { trial: true })

    await grantTrial(first.restaurant.id, first.owner.id)
    await grantTrial(second.restaurant.id, second.owner.id)

    expect(await subscriptionCountFor(first.restaurant.id)).toBe(0)
    expect(await subscriptionCountFor(second.restaurant.id)).toBe(1)
    expect(await trialCountFor(first.owner.id)).toBe(MAX_TRIALS_PER_USER)
    expect(await trialCountFor(second.owner.id)).toBe(1)
  })
})
