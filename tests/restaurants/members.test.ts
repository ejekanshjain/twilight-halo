import { afterEach, describe, expect, test } from 'bun:test'
import {
  cancelInvitationAction,
  changeMemberRoleAction,
  getInvitationsAction,
  getMembersAction,
  getTransferTargetsAction,
  inviteMemberAction,
  removeMemberAction,
  transferOwnershipAction
} from '~/app/(app)/actions/members'
import {
  asUser,
  expectData,
  expectServerError,
  Fixtures,
  getMembership
} from '../helpers'

describe('members', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('owner can list members including owner/admin/staff', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const list = await asUser(ws.owner, () =>
      getMembersAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20
      })
    )
    expectData(list)
    expect(list.data[1]).toBeGreaterThanOrEqual(3)
  })

  test('staff can list members (read) but cannot invite', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const list = await asUser(ws.staff, () =>
      getMembersAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20
      })
    )
    expectData(list)

    expectServerError(
      await asUser(ws.staff, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: 'newhire@example.com',
          role: 'staff'
        })
      )
    )
  })

  test('owner can invite member and cancel invitation', async () => {
    const ws = await fx.workspace({ plan: 'ultimate' })
    const email = `invite-${Date.now()}@example.com`

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email,
        role: 'staff'
      })
    )
    expectData(invited)
    expect(invited.data.email).toBe(email)
    expect(invited.data.status).toBe('pending')

    const invites = await asUser(ws.admin, () =>
      getInvitationsAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 10
      })
    )
    expectData(invites)
    expect(invites.data[0].some(i => i.email === email)).toBe(true)

    // cannot invite same email twice while pending
    expectServerError(
      await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email,
          role: 'admin'
        })
      )
    )

    // cannot invite self
    expectServerError(
      await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: ws.owner.email,
          role: 'staff'
        })
      )
    )

    const cancelled = await asUser(ws.owner, () =>
      cancelInvitationAction({
        restaurantId: ws.restaurant.id,
        invitationId: invited.data.id
      })
    )
    expectData(cancelled)
  })

  test('cannot invite existing member', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: ws.staff.email,
          role: 'admin'
        })
      )
    )
  })

  test('staff quota blocks inviting when max staff reached', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    // owner not counted as staff; admin+staff already = 2
    await fx.updatePlan(ws.plan.id, { maxStaffUsers: 2 })

    expectServerError(
      await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: `quota-${Date.now()}@example.com`,
          role: 'staff'
        })
      )
    )
  })

  test('admin can change staff role and owner can remove staff', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const membership = await getMembership(ws.restaurant.id, ws.staff.id)
    expect(membership).toBeTruthy()

    const changed = await asUser(ws.admin, () =>
      changeMemberRoleAction({
        restaurantId: ws.restaurant.id,
        membershipId: membership!.id,
        role: 'admin'
      })
    )
    expectData(changed)
    expect(changed.data.role).toBe('admin')

    // cannot change owner's role
    const ownerMembership = await getMembership(
      ws.restaurant.id,
      ws.owner.id
    )
    expectServerError(
      await asUser(ws.admin, () =>
        changeMemberRoleAction({
          restaurantId: ws.restaurant.id,
          membershipId: ownerMembership!.id,
          role: 'staff'
        })
      )
    )

    // remove former staff (now admin)
    const removed = await asUser(ws.owner, () =>
      removeMemberAction({
        restaurantId: ws.restaurant.id,
        membershipId: membership!.id
      })
    )
    expectData(removed)
  })

  test('cannot remove primary owner', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const ownerMembership = await getMembership(
      ws.restaurant.id,
      ws.owner.id
    )

    expectServerError(
      await asUser(ws.admin, () =>
        removeMemberAction({
          restaurantId: ws.restaurant.id,
          membershipId: ownerMembership!.id
        })
      )
    )
  })

  test('owner can transfer ownership to another member', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const targets = await asUser(ws.owner, () =>
      getTransferTargetsAction({ restaurantId: ws.restaurant.id })
    )
    expectData(targets)
    expect(targets.data.some(t => t.userId === ws.admin.id)).toBe(true)

    const transferred = await asUser(ws.owner, () =>
      transferOwnershipAction({
        restaurantId: ws.restaurant.id,
        newOwnerUserId: ws.admin.id,
        confirmation: 'TRANSFER'
      })
    )
    expectData(transferred)

    // old owner can no longer transfer (not owner)
    expectServerError(
      await asUser(ws.owner, () =>
        transferOwnershipAction({
          restaurantId: ws.restaurant.id,
          newOwnerUserId: ws.staff.id,
          confirmation: 'TRANSFER'
        })
      )
    )
  })

  test('staff cannot transfer ownership', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.staff, () =>
        transferOwnershipAction({
          restaurantId: ws.restaurant.id,
          newOwnerUserId: ws.admin.id,
          confirmation: 'TRANSFER'
        })
      )
    )
  })

  test('outsider cannot list members', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(other.owner, () =>
        getMembersAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      )
    )
  })
})
