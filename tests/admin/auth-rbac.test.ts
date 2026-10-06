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
  getUserById,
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
      () => getUserById({ userId: 'user_whatever' }),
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
    // The user detail page reads through this action, so a platform admin
    // cannot reach another user's row by visiting /admin/settings/users/<id>.
    expectServerError(
      await asUser(admin, () => getUserById({ userId: admin.id })),
      'Forbidden'
    )
  })

  test('getUserById returns form fields to a superadmin and rejects unknown ids', async () => {
    const superadmin = await fx.platformUser('superadmin')
    const ws = await fx.workspace({ plan: 'pro' })

    const found = await asUser(superadmin, () =>
      getUserById({ userId: ws.owner.id })
    )
    expectData(found)
    expect(found.data.id).toBe(ws.owner.id)
    expect(found.data.email).toBe(ws.owner.email)
    // Only the columns the edit form binds are returned.
    expect(Object.keys(found.data).sort()).toEqual([
      'email',
      'id',
      'name',
      'phone',
      'role'
    ])

    expectServerError(
      await asUser(superadmin, () => getUserById({ userId: 'user_missing' })),
      'not found'
    )
  })

  test('superadmin can list distinct roles and search them', async () => {
    const superadmin = await fx.platformUser('superadmin')
    await fx.workspace({ plan: 'pro' })

    const roles = await asUser(superadmin, () =>
      getDistinctRoles({ page: 1, limit: 10 })
    )
    expectData(roles)
    expect(roles.data.some(r => r.value === 'user' && r.label === 'User')).toBe(
      true
    )
    expect(
      roles.data.some(r => r.value === 'superadmin' && r.label === 'Superadmin')
    ).toBe(true)

    const filtered = await asUser(superadmin, () =>
      getDistinctRoles({ page: 1, limit: 10, search: 'super' })
    )
    expectData(filtered)
    expect(filtered.data.length).toBeGreaterThan(0)
    expect(filtered.data.every(r => r.value.includes('super'))).toBe(true)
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

  test('the last superadmin cannot demote themselves', async () => {
    const { db } = await import('~/db')
    const { usersTable } = await import('~/db/schema')
    const { eq } = await import('drizzle-orm')

    // Clear any leftover platform superadmins so this account is truly last.
    await db.delete(usersTable).where(eq(usersTable.role, 'superadmin'))

    const only = await fx.platformUser('superadmin')

    expectServerError(
      await asUser(only, () =>
        updateUser({
          id: only.id,
          name: only.name,
          email: only.email,
          role: 'admin'
        })
      ),
      'Promote another superadmin'
    )

    const peer = await fx.platformUser('superadmin')
    expectData(
      await asUser(peer, () =>
        updateUser({
          id: only.id,
          name: only.name,
          email: only.email,
          role: 'admin'
        })
      )
    )
  })

  test('admin can update support ticket status; regular user cannot', async () => {
    const { createSupportTicketAction } =
      await import('~/app/actions/support-tickets')
    const ws = await fx.workspace({ plan: 'pro' })
    const admin = await fx.platformUser('admin')

    const ticket = await asUser(ws.owner, () =>
      createSupportTicketAction({
        restaurantId: ws.restaurant.id,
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
      'permission'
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
