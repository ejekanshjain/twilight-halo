import { afterEach, describe, expect, test } from 'bun:test'
import { and, eq } from 'drizzle-orm'
import { db } from '~/db'
import { subscriptionsTable } from '~/db/schema'
import { activePlanAssignmentWhere } from '~/lib/plan-assignments'
import { Fixtures } from '../helpers'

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
