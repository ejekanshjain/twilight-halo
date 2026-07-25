import { afterEach, describe, expect, test } from 'bun:test'
import { getContactLeads } from '~/app/(admin)/actions/contact-leads'
import { getAdminDashboard } from '~/app/(admin)/actions/dashboard'
import { getFeedbacks } from '~/app/(admin)/actions/feedbacks'
import { getPlans } from '~/app/(admin)/actions/plans'
import {
  assignRestaurantPlan,
  getAssignablePlans,
  getRestaurants
} from '~/app/(admin)/actions/restaurants'
import {
  createUser,
  getDistinctRoles,
  getUsers,
  updateUser
} from '~/app/(admin)/actions/users'
import {
  getAdminSupportTicketsAction,
  updateSupportTicketStatusAction
} from '~/app/actions/support-tickets'
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  Fixtures
} from '../helpers'

describe('admin panel auth & RBAC', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('anonymous cannot access any admin action', async () => {
    const from = new Date(Date.now() - 7 * 86400000)
    const to = new Date()

    const calls: Array<() => Promise<{ serverError?: string } | undefined>> = [
      () => getAdminDashboard({ from, to }),
      () => getRestaurants({ page: 1, limit: 10 }),
      () => getPlans({ page: 1, limit: 10 }),
      () => getFeedbacks({ page: 1, limit: 10 }),
      () => getContactLeads({ page: 1, limit: 10 }),
      () => getAssignablePlans(),
      () => getUsers({ page: 1, limit: 10 }),
      () => getAdminSupportTicketsAction({ page: 1, limit: 10 })
    ]

    for (const call of calls) {
      expectServerError(await asAnonymous(call), 'Unauthorized')
    }
  })

  test('regular restaurant user is Forbidden from admin actions', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const from = new Date(Date.now() - 7 * 86400000)
    const to = new Date()

    expectServerError(
      await asUser(ws.owner, () => getAdminDashboard({ from, to })),
      'Forbidden'
    )
    expectServerError(
      await asUser(ws.owner, () => getRestaurants({ page: 1, limit: 10 })),
      'Forbidden'
    )
    expectServerError(
      await asUser(ws.owner, () => getPlans({ page: 1, limit: 10 })),
      'Forbidden'
    )
    expectServerError(
      await asUser(ws.owner, () => getUsers({ page: 1, limit: 10 })),
      'Forbidden'
    )
    expectServerError(
      await asUser(ws.owner, () =>
        assignRestaurantPlan({
          restaurantId: ws.restaurant.id,
          planId: ws.plan.id
        })
      ),
      'Forbidden'
    )
  })

  test('platform admin can use admin reads but not superadmin user management', async () => {
    const admin = await fx.platformUser('admin')
    const from = new Date(Date.now() - 7 * 86400000)
    const to = new Date()

    expectData(await asUser(admin, () => getAdminDashboard({ from, to })))
    expectData(
      await asUser(admin, () => getRestaurants({ page: 1, limit: 10 }))
    )
    expectData(await asUser(admin, () => getPlans({ page: 1, limit: 10 })))
    expectData(await asUser(admin, () => getFeedbacks({ page: 1, limit: 10 })))
    expectData(
      await asUser(admin, () => getContactLeads({ page: 1, limit: 10 }))
    )
    expectData(
      await asUser(admin, () =>
        getAdminSupportTicketsAction({ page: 1, limit: 10 })
      )
    )

    // Superadmin-only
    expectServerError(
      await asUser(admin, () => getUsers({ page: 1, limit: 10 })),
      'Forbidden'
    )
    expectServerError(
      await asUser(admin, () => getDistinctRoles({ page: 1, limit: 10 })),
      'Forbidden'
    )
    expectServerError(
      await asUser(admin, () =>
        createUser({
          name: 'Nope',
          email: `blocked-${Date.now()}@example.com`,
          role: 'user'
        })
      ),
      'Forbidden'
    )
  })

  test('superadmin can manage platform users', async () => {
    const superadmin = await fx.platformUser('superadmin')

    const created = await asUser(superadmin, () =>
      createUser({
        name: 'Created By Super',
        email: `super-create-${Date.now()}@example.com`,
        role: 'admin'
      })
    )
    expectData<NonNullable<(typeof created)['data']>>(created)
    const createdUser = created.data
    expect(createdUser.role).toBe('admin')

    const { db } = await import('~/db')
    const { usersTable } = await import('~/db/schema')
    const { eq } = await import('drizzle-orm')

    const list = await asUser(superadmin, () =>
      getUsers({
        page: 1,
        limit: 50,
        search: createdUser.email
      })
    )
    expectData(list)
    expect(list.data[0].some(u => u.id === createdUser.id)).toBe(true)

    const updated = await asUser(superadmin, () =>
      updateUser({
        id: createdUser.id,
        name: 'Renamed Admin',
        email: createdUser.email,
        role: 'user'
      })
    )
    expectData<NonNullable<(typeof updated)['data']>>(updated)
    expect(updated.data.name).toBe('Renamed Admin')
    expect(updated.data.role).toBe('user')

    // Cleanup created user so it does not leak
    await db.delete(usersTable).where(eq(usersTable.id, createdUser.id))
  })

  test('admin can update support ticket status; regular user cannot', async () => {
    const { createSupportTicketAction } =
      await import('~/app/actions/support-tickets')
    const ws = await fx.workspace({ plan: 'pro' })
    const admin = await fx.platformUser('admin')

    const ticket = await asUser(ws.owner, () =>
      createSupportTicketAction({
        subject: 'Need help',
        priority: 'high',
        message: 'Details'
      })
    )
    expectData(ticket)

    expectServerError(
      await asUser(ws.owner, () =>
        updateSupportTicketStatusAction({
          ticketId: ticket.data.id,
          status: 'in_progress'
        })
      ),
      'Forbidden'
    )

    const updated = await asUser(admin, () =>
      updateSupportTicketStatusAction({
        ticketId: ticket.data.id,
        status: 'in_progress'
      })
    )
    expectData(updated)
    expect(updated.data?.status).toBe('in_progress')
  })
})
