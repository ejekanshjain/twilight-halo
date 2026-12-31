import { afterEach, describe, expect, setSystemTime, test } from 'bun:test'
import { eq, sql } from 'drizzle-orm'
import {
  acceptInvitationAction,
  cancelInvitationAction,
  changeMemberRoleAction,
  declineInvitationAction,
  getInvitationByTokenAction,
  getInvitationsAction,
  getMembersAction,
  getTransferTargetsAction,
  inviteMemberAction,
  leaveRestaurantAction,
  removeMemberAction,
  resendInvitationAction,
  transferOwnershipAction
} from '~/app/(app)/actions/members'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import {
  restaurantInvitationSendCountsTable,
  restaurantInvitationsTable,
  restaurantUsersTable,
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
import {
  asAnonymous,
  asUser,
  expectData,
  expectServerError,
  expectValidationError,
  Fixtures,
  getMembership,
  getRestaurantById
} from '../helpers'

describe('members', () => {
  const fx = new Fixtures()
  afterEach(() => {
    setSystemTime()
    return fx.cleanup()
  })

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

  test('pending invitations count toward the staff seat limit', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    // admin+staff = 2; one pending fills the last seat when max is 3
    await fx.updatePlan(ws.plan.id, { maxStaffUsers: 3 })

    expectData(
      await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: `pending-seat-${Date.now()}@example.com`,
          role: 'staff'
        })
      )
    )

    expectServerError(
      await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: `pending-seat-blocked-${Date.now()}@example.com`,
          role: 'admin'
        })
      ),
      'staff users'
    )
  })

  test('trial plan blocks inviting and resending', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    await fx.updatePlan(ws.plan.id, { trial: true })

    expectServerError(
      await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: `trial-invite-${Date.now()}@example.com`,
          role: 'staff'
        })
      ),
      'not included on a trial'
    )

    await fx.updatePlan(ws.plan.id, { trial: false })
    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: `trial-resend-${Date.now()}@example.com`,
        role: 'staff'
      })
    )
    expectData(invited)

    await fx.updatePlan(ws.plan.id, { trial: true })
    expectServerError(
      await asUser(ws.owner, () =>
        resendInvitationAction({
          restaurantId: ws.restaurant.id,
          invitationId: invited.data.id
        })
      ),
      'not included on a trial'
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
    const ownerMembership = await getMembership(ws.restaurant.id, ws.owner.id)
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
    const ownerMembership = await getMembership(ws.restaurant.id, ws.owner.id)

    expectServerError(
      await asUser(ws.admin, () =>
        removeMemberAction({
          restaurantId: ws.restaurant.id,
          membershipId: ownerMembership!.id
        })
      )
    )

    expectServerError(
      await asUser(ws.owner, () =>
        removeMemberAction({
          restaurantId: ws.restaurant.id,
          membershipId: ownerMembership!.id
        })
      ),
      'primary owner'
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

    const restaurant = await getRestaurantById(ws.restaurant.id)
    expect(restaurant?.ownerId).toBe(ws.admin.id)

    // Exactly one membership has role owner, and it matches restaurants.ownerId
    const members = await db.query.restaurantUsersTable.findMany({
      where: eq(restaurantUsersTable.restaurantId, ws.restaurant.id),
      columns: { userId: true, role: true }
    })
    const ownerRows = members.filter(m => m.role === 'owner')
    expect(ownerRows).toHaveLength(1)
    expect(ownerRows[0]!.userId).toBe(ws.admin.id)
    expect(members.find(m => m.userId === ws.owner.id)?.role).toBe('admin')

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

  test('transfer rejects a target that is no longer a member', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const staffMembership = await getMembership(ws.restaurant.id, ws.staff.id)

    expectData(
      await asUser(ws.owner, () =>
        removeMemberAction({
          restaurantId: ws.restaurant.id,
          membershipId: staffMembership!.id
        })
      )
    )

    expectServerError(
      await asUser(ws.owner, () =>
        transferOwnershipAction({
          restaurantId: ws.restaurant.id,
          newOwnerUserId: ws.staff.id,
          confirmation: 'TRANSFER'
        })
      ),
      'not a member'
    )

    const restaurant = await getRestaurantById(ws.restaurant.id)
    expect(restaurant?.ownerId).toBe(ws.owner.id)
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

  test('accept invitation creates membership in a transaction', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    // Invitee is a real user (owner of another throwaway workspace)
    const inviteeWs = await fx.workspace({ plan: 'pro' })

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: inviteeWs.owner.email,
        role: 'staff'
      })
    )
    expectData(invited)
    expect(invited.data.token).toBeTruthy()

    // Wrong account cannot view invite details
    const wrongToken = await asUser(ws.admin, () =>
      getInvitationByTokenAction({ token: invited.data.token })
    )
    expectData(wrongToken)
    expect(wrongToken.data.ok).toBe(false)
    if (!wrongToken.data.ok) {
      expect(wrongToken.data.reason).toBe('wrong_account')
    }

    // Correct invitee can load and accept
    const byToken = await asUser(inviteeWs.owner, () =>
      getInvitationByTokenAction({ token: invited.data.token })
    )
    expectData(byToken)
    expect(byToken.data.ok).toBe(true)

    const accepted = await asUser(inviteeWs.owner, () =>
      acceptInvitationAction({ token: invited.data.token })
    )
    expectData(accepted)
    expect(accepted.data.restaurantId).toBe(ws.restaurant.id)

    const membership = await getMembership(ws.restaurant.id, inviteeWs.owner.id)
    expect(membership?.role).toBe('staff')

    // Re-accept fails
    expectServerError(
      await asUser(inviteeWs.owner, () =>
        acceptInvitationAction({ token: invited.data.token })
      ),
      'already been accepted'
    )
  })

  test('revoked invitation cannot be accepted', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const inviteeWs = await fx.workspace({ plan: 'pro' })

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: inviteeWs.owner.email,
        role: 'admin'
      })
    )
    expectData(invited)

    await asUser(ws.owner, () =>
      cancelInvitationAction({
        restaurantId: ws.restaurant.id,
        invitationId: invited.data.id
      })
    )

    expectServerError(
      await asUser(inviteeWs.owner, () =>
        acceptInvitationAction({ token: invited.data.token })
      ),
      'revoked'
    )
  })

  test('invitee can decline a pending invitation', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const inviteeWs = await fx.workspace({ plan: 'pro' })

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: inviteeWs.owner.email,
        role: 'staff'
      })
    )
    expectData(invited)

    const declined = await asUser(inviteeWs.owner, () =>
      declineInvitationAction({ token: invited.data.token })
    )
    expectData(declined)
    expect(declined.data.restaurantId).toBe(ws.restaurant.id)

    const byToken = await asUser(inviteeWs.owner, () =>
      getInvitationByTokenAction({ token: invited.data.token })
    )
    expectData(byToken)
    expect(byToken.data.ok).toBe(true)
    if (byToken.data.ok) {
      expect(byToken.data.invitation.status).toBe('declined')
    }

    expectServerError(
      await asUser(inviteeWs.owner, () =>
        acceptInvitationAction({ token: invited.data.token })
      ),
      'declined'
    )

    const membership = await getMembership(ws.restaurant.id, inviteeWs.owner.id)
    expect(membership).toBeUndefined()

    // Declining frees the email so the restaurant can invite again
    const reinvited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: inviteeWs.owner.email,
        role: 'staff'
      })
    )
    expectData(reinvited)
    expect(reinvited.data.id).not.toBe(invited.data.id)
    expect(reinvited.data.status).toBe('pending')
  })

  test('wrong account cannot decline an invitation', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const inviteeWs = await fx.workspace({ plan: 'pro' })

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: inviteeWs.owner.email,
        role: 'staff'
      })
    )
    expectData(invited)

    expectServerError(
      await asUser(ws.admin, () =>
        declineInvitationAction({ token: invited.data.token })
      ),
      'different email'
    )

    const row = await db.query.restaurantInvitationsTable.findFirst({
      where: eq(restaurantInvitationsTable.id, invited.data.id)
    })
    expect(row?.status).toBe('pending')
  })

  test('declined invitation cannot be resent', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const inviteeWs = await fx.workspace({ plan: 'pro' })

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: inviteeWs.owner.email,
        role: 'staff'
      })
    )
    expectData(invited)

    expectData(
      await asUser(inviteeWs.owner, () =>
        declineInvitationAction({ token: invited.data.token })
      )
    )

    expectServerError(
      await asUser(ws.owner, () =>
        resendInvitationAction({
          restaurantId: ws.restaurant.id,
          invitationId: invited.data.id
        })
      ),
      'declined'
    )
  })

  test('revoked invitation cannot be resent', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const inviteeWs = await fx.workspace({ plan: 'pro' })

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: inviteeWs.owner.email,
        role: 'staff'
      })
    )
    expectData(invited)

    expectData(
      await asUser(ws.owner, () =>
        cancelInvitationAction({
          restaurantId: ws.restaurant.id,
          invitationId: invited.data.id
        })
      )
    )

    expectServerError(
      await asUser(ws.owner, () =>
        resendInvitationAction({
          restaurantId: ws.restaurant.id,
          invitationId: invited.data.id
        })
      ),
      'revoked'
    )

    // Still revoked: no fresh pending token, accept still fails
    expectServerError(
      await asUser(inviteeWs.owner, () =>
        acceptInvitationAction({ token: invited.data.token })
      ),
      'revoked'
    )

    // A new invitation for the same email is the supported path after revoke
    const reinvited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: inviteeWs.owner.email,
        role: 'staff'
      })
    )
    expectData(reinvited)
    expect(reinvited.data.id).not.toBe(invited.data.id)
    expect(reinvited.data.status).toBe('pending')
  })

  test('resend invitation issues a new token', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const inviteeWs = await fx.workspace({ plan: 'pro' })

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: inviteeWs.owner.email,
        role: 'staff'
      })
    )
    expectData(invited)
    const oldToken = invited.data.token

    // DB NOW() ignores bun:test setSystemTime, so backdate with SQL.
    await db.execute(
      sql`update restaurant_invitations set updated_at = now() - interval '16 minutes' where id = ${invited.data.id}`
    )

    const resent = await asUser(ws.admin, () =>
      resendInvitationAction({
        restaurantId: ws.restaurant.id,
        invitationId: invited.data.id
      })
    )
    expectData(resent)
    expect(resent.data.token).not.toBe(oldToken)
    expect(resent.data.status).toBe('pending')

    // Old token no longer resolves
    const stale = await asUser(inviteeWs.owner, () =>
      getInvitationByTokenAction({ token: oldToken })
    )
    expectData(stale)
    expect(stale.data.ok).toBe(false)

    // New token works
    const accepted = await asUser(inviteeWs.owner, () =>
      acceptInvitationAction({ token: resent.data.token })
    )
    expectData(accepted)
  })

  test('admin can remove themselves', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const adminMembership = await getMembership(ws.restaurant.id, ws.admin.id)

    expectData(
      await asUser(ws.admin, () =>
        removeMemberAction({
          restaurantId: ws.restaurant.id,
          membershipId: adminMembership!.id
        })
      )
    )

    expect(await getMembership(ws.restaurant.id, ws.admin.id)).toBeUndefined()
  })

  test('admin cannot demote themselves', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const adminMembership = await getMembership(ws.restaurant.id, ws.admin.id)

    expectServerError(
      await asUser(ws.admin, () =>
        changeMemberRoleAction({
          restaurantId: ws.restaurant.id,
          membershipId: adminMembership!.id,
          role: 'staff'
        })
      ),
      'your own role'
    )
  })

  test('admin can change and remove another admin', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const extraAdmin = await fx.addMember(ws.restaurant.id, 'admin')
    const membership = await getMembership(ws.restaurant.id, extraAdmin.id)
    expect(membership).toBeTruthy()

    const changed = await asUser(ws.admin, () =>
      changeMemberRoleAction({
        restaurantId: ws.restaurant.id,
        membershipId: membership!.id,
        role: 'staff'
      })
    )
    expectData(changed)
    expect(changed.data.role).toBe('staff')

    expectData(
      await asUser(ws.admin, () =>
        removeMemberAction({
          restaurantId: ws.restaurant.id,
          membershipId: membership!.id
        })
      )
    )
  })

  test('owner can demote and remove an admin', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const extraAdmin = await fx.addMember(ws.restaurant.id, 'admin')
    const membership = await getMembership(ws.restaurant.id, extraAdmin.id)
    expect(membership).toBeTruthy()

    const demoted = await asUser(ws.owner, () =>
      changeMemberRoleAction({
        restaurantId: ws.restaurant.id,
        membershipId: membership!.id,
        role: 'staff'
      })
    )
    expectData(demoted)
    expect(demoted.data.role).toBe('staff')

    expectData(
      await asUser(ws.owner, () =>
        removeMemberAction({
          restaurantId: ws.restaurant.id,
          membershipId: membership!.id
        })
      )
    )
  })

  test('cannot transfer ownership to a non-member', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.owner, () =>
        transferOwnershipAction({
          restaurantId: ws.restaurant.id,
          newOwnerUserId: other.owner.id,
          confirmation: 'TRANSFER'
        })
      ),
      'not a member'
    )
  })

  test('anonymous cannot invite or list members', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asAnonymous(() =>
        getMembersAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      ),
      'Unauthorized'
    )

    expectServerError(
      await asAnonymous(() =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: 'x@example.com',
          role: 'staff'
        })
      ),
      'Unauthorized'
    )
  })

  test('staff cannot change roles or cancel invitations', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const membership = await getMembership(ws.restaurant.id, ws.admin.id)

    expectServerError(
      await asUser(ws.staff, () =>
        changeMemberRoleAction({
          restaurantId: ws.restaurant.id,
          membershipId: membership!.id,
          role: 'staff'
        })
      )
    )

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: `staff-block-${Date.now()}@example.com`,
        role: 'staff'
      })
    )
    expectData(invited)

    expectServerError(
      await asUser(ws.staff, () =>
        cancelInvitationAction({
          restaurantId: ws.restaurant.id,
          invitationId: invited.data.id
        })
      )
    )
  })

  test('staff cannot list invitations', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.staff, () =>
        getInvitationsAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      )
    )
  })

  test('outsider and anonymous cannot list invitations', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(other.owner, () =>
        getInvitationsAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      )
    )

    expectServerError(
      await asAnonymous(() =>
        getInvitationsAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 10
        })
      ),
      'Unauthorized'
    )
  })

  test('outsider cannot invite to another restaurant', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const other = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(other.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: `outsider-invite-${Date.now()}@example.com`,
          role: 'staff'
        })
      )
    )
  })

  test('invite validation rejects role owner', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: `owner-role-${Date.now()}@example.com`,
          role: 'owner' as 'staff'
        })
      )
    )
  })

  test('accept invitation fails when signed-in email does not match', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const inviteeWs = await fx.workspace({ plan: 'pro' })
    const otherWs = await fx.workspace({ plan: 'pro' })

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: inviteeWs.owner.email,
        role: 'staff'
      })
    )
    expectData(invited)

    expectServerError(
      await asUser(otherWs.owner, () =>
        acceptInvitationAction({ token: invited.data.token })
      ),
      'different email'
    )

    const membership = await getMembership(ws.restaurant.id, otherWs.owner.id)
    expect(membership).toBeUndefined()
  })

  test('expired invitation cannot be accepted and is marked expired', async () => {
    setSystemTime(new Date('2026-01-01T12:00:00.000Z'))
    try {
      const ws = await fx.workspace({ plan: 'pro' })
      const inviteeWs = await fx.workspace({ plan: 'pro' })

      const invited = await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: inviteeWs.owner.email,
          role: 'staff'
        })
      )
      expectData(invited)
      expect(invited.data.expiresAt.getTime()).toBe(
        new Date('2026-01-08T12:00:00.000Z').getTime()
      )

      // Past the 7-day TTL
      setSystemTime(new Date('2026-01-09T12:00:00.000Z'))

      const byToken = await asUser(inviteeWs.owner, () =>
        getInvitationByTokenAction({ token: invited.data.token })
      )
      expectData(byToken)
      expect(byToken.data.ok).toBe(true)
      if (byToken.data.ok) {
        expect(byToken.data.invitation.status).toBe('expired')
      }

      expectServerError(
        await asUser(inviteeWs.owner, () =>
          acceptInvitationAction({ token: invited.data.token })
        ),
        'expired'
      )

      const row = await db.query.restaurantInvitationsTable.findFirst({
        where: eq(restaurantInvitationsTable.id, invited.data.id),
        columns: { status: true }
      })
      expect(row?.status).toBe('expired')

      const membership = await getMembership(
        ws.restaurant.id,
        inviteeWs.owner.id
      )
      expect(membership).toBeUndefined()
    } finally {
      setSystemTime()
    }
  })

  test('invitation expiry is exclusive at the exact TTL boundary', async () => {
    setSystemTime(new Date('2026-01-01T12:00:00.000Z'))
    try {
      const ws = await fx.workspace({ plan: 'pro' })
      const inviteeWs = await fx.workspace({ plan: 'pro' })

      const invited = await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: inviteeWs.owner.email,
          role: 'staff'
        })
      )
      expectData(invited)

      setSystemTime(invited.data.expiresAt)

      const byToken = await asUser(inviteeWs.owner, () =>
        getInvitationByTokenAction({ token: invited.data.token })
      )
      expectData(byToken)
      expect(byToken.data.ok).toBe(true)
      if (byToken.data.ok) {
        expect(byToken.data.invitation.status).toBe('expired')
      }

      expectServerError(
        await asUser(inviteeWs.owner, () =>
          acceptInvitationAction({ token: invited.data.token })
        ),
        'expired'
      )
    } finally {
      setSystemTime()
    }
  })

  test('invitation status filters use the effective expiry status', async () => {
    setSystemTime(new Date('2026-01-01T12:00:00.000Z'))
    try {
      const ws = await fx.workspace({ plan: 'pro' })
      const expiredInvitee = await fx.workspace({ plan: 'pro' })
      const pendingInvitee = await fx.workspace({ plan: 'pro' })

      const expired = await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: expiredInvitee.owner.email,
          role: 'staff'
        })
      )
      expectData(expired)

      setSystemTime(expired.data.expiresAt)

      const pending = await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: pendingInvitee.owner.email,
          role: 'staff'
        })
      )
      expectData(pending)

      const listByStatus = (status: 'pending' | 'expired') =>
        asUser(ws.owner, () =>
          getInvitationsAction({
            restaurantId: ws.restaurant.id,
            page: 1,
            limit: 20,
            filters: { status: [status] }
          })
        )

      const pendingList = await listByStatus('pending')
      expectData(pendingList)
      expect(pendingList.data[1]).toBe(1)
      expect(pendingList.data[0].map(row => row.id)).toEqual([pending.data.id])
      expect(pendingList.data[0][0]?.status).toBe('pending')

      const expiredList = await listByStatus('expired')
      expectData(expiredList)
      expect(expiredList.data[1]).toBe(1)
      expect(expiredList.data[0].map(row => row.id)).toEqual([expired.data.id])
      expect(expiredList.data[0][0]?.status).toBe('expired')

      const byEmail = await asUser(ws.owner, () =>
        getInvitationsAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 20,
          search: pendingInvitee.owner.email
        })
      )
      expectData(byEmail)
      expect(byEmail.data[0].map(row => row.id)).toEqual([pending.data.id])

      const byEmailSort = await asUser(ws.owner, () =>
        getInvitationsAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 20,
          sortBy: 'email',
          sortOrder: SortOrderEnum.ASC
        })
      )
      expectData(byEmailSort)
      const emails = byEmailSort.data[0].map(row => row.email)
      expect(emails).toEqual([...emails].sort())

      const byRole = await asUser(ws.owner, () =>
        getInvitationsAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 20,
          sortBy: 'role',
          sortOrder: SortOrderEnum.ASC
        })
      )
      expectData(byRole)
      expect(byRole.data[1]).toBe(2)
    } finally {
      setSystemTime()
    }
  })

  test('accepting an invitation fills the last staff seat', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    // admin+staff already use 2, so one seat is left for the invitee
    await fx.updatePlan(ws.plan.id, { maxStaffUsers: 3 })
    const invitee = (await fx.workspace()).owner

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: invitee.email,
        role: 'staff'
      })
    )
    expectData(invited)

    const invitation = await db.query.restaurantInvitationsTable.findFirst({
      where: eq(restaurantInvitationsTable.email, invitee.email)
    })
    const accepted = await asUser(invitee, () =>
      acceptInvitationAction({ token: invitation!.token })
    )
    expectData(accepted)
  })

  test('after a downgrade, pending invitations fill the free seats and no more', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const first = (await fx.workspace()).owner
    const second = (await fx.workspace()).owner

    for (const invitee of [first, second]) {
      expectData(
        await asUser(ws.owner, () =>
          inviteMemberAction({
            restaurantId: ws.restaurant.id,
            email: invitee.email,
            role: 'staff'
          })
        )
      )
    }
    // admin+staff use 2, so the new limit leaves one seat for two invitations
    await fx.updatePlan(ws.plan.id, { maxStaffUsers: 3 })

    const accept = async (invitee: typeof first) => {
      const invitation = await db.query.restaurantInvitationsTable.findFirst({
        where: eq(restaurantInvitationsTable.email, invitee.email)
      })
      return asUser(invitee, () =>
        acceptInvitationAction({ token: invitation!.token })
      )
    }

    expectData(await accept(first))
    expectServerError(await accept(second), 'staff users')
  })

  test('accept fails when staff quota is full after invite was created', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const inviteeWs = await fx.workspace({ plan: 'pro' })

    // Under quota at invite time (pro defaults leave headroom for admin+staff)
    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: inviteeWs.owner.email,
        role: 'staff'
      })
    )
    expectData(invited)

    // Fill seats: owner is not counted; admin+staff already use 2
    await fx.updatePlan(ws.plan.id, { maxStaffUsers: 2 })

    expectServerError(
      await asUser(inviteeWs.owner, () =>
        acceptInvitationAction({ token: invited.data.token })
      )
    )

    const membership = await getMembership(ws.restaurant.id, inviteeWs.owner.id)
    expect(membership).toBeUndefined()
  })

  test('unknown invitation token is not found', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const bogus = 'not_a_real_invitation_token_xxxxxxxx'

    expectServerError(
      await asUser(ws.owner, () => declineInvitationAction({ token: bogus })),
      'not found'
    )

    const byToken = await asUser(ws.owner, () =>
      getInvitationByTokenAction({ token: bogus })
    )
    expectData(byToken)
    expect(byToken.data.ok).toBe(false)
    if (!byToken.data.ok) {
      expect(byToken.data.reason).toBe('not_found')
    }

    expectServerError(
      await asUser(ws.owner, () => acceptInvitationAction({ token: bogus })),
      'not found'
    )
  })

  test('accepted invitation cannot be resent', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const inviteeWs = await fx.workspace({ plan: 'pro' })

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: inviteeWs.owner.email,
        role: 'staff'
      })
    )
    expectData(invited)

    expectData(
      await asUser(inviteeWs.owner, () =>
        acceptInvitationAction({ token: invited.data.token })
      )
    )

    expectServerError(
      await asUser(ws.owner, () =>
        resendInvitationAction({
          restaurantId: ws.restaurant.id,
          invitationId: invited.data.id
        })
      ),
      'already been accepted'
    )
  })

  test('transfer to self is rejected', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.owner, () =>
        transferOwnershipAction({
          restaurantId: ws.restaurant.id,
          newOwnerUserId: ws.owner.id,
          confirmation: 'TRANSFER'
        })
      ),
      'already the owner'
    )
  })

  test('transfer confirmation must be exactly TRANSFER', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        transferOwnershipAction({
          restaurantId: ws.restaurant.id,
          newOwnerUserId: ws.admin.id,
          confirmation: 'transfer' as 'TRANSFER'
        })
      )
    )

    expectValidationError(
      await asUser(ws.owner, () =>
        transferOwnershipAction({
          restaurantId: ws.restaurant.id,
          newOwnerUserId: ws.admin.id,
          confirmation: 'YES' as 'TRANSFER'
        })
      )
    )

    const restaurant = await getRestaurantById(ws.restaurant.id)
    expect(restaurant?.ownerId).toBe(ws.owner.id)
  })
})

describe('members security (IDOR, scoping)', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('IDOR: membership and invitation ids are scoped to restaurant', async () => {
    const victim = await fx.workspace({ plan: 'pro' })
    const attacker = await fx.workspace({ plan: 'pro' })

    const victimStaffMembership = await getMembership(
      victim.restaurant.id,
      victim.staff.id
    )
    expect(victimStaffMembership).toBeTruthy()

    expectServerError(
      await asUser(attacker.owner, () =>
        changeMemberRoleAction({
          restaurantId: attacker.restaurant.id,
          membershipId: victimStaffMembership!.id,
          role: 'admin'
        })
      ),
      'not found'
    )
    expectServerError(
      await asUser(attacker.owner, () =>
        removeMemberAction({
          restaurantId: attacker.restaurant.id,
          membershipId: victimStaffMembership!.id
        })
      ),
      'not found'
    )

    const invited = await asUser(victim.owner, () =>
      inviteMemberAction({
        restaurantId: victim.restaurant.id,
        email: `idor-invite-${Date.now()}@example.com`,
        role: 'staff'
      })
    )
    expectData(invited)
    expectServerError(
      await asUser(attacker.owner, () =>
        cancelInvitationAction({
          restaurantId: attacker.restaurant.id,
          invitationId: invited.data.id
        })
      ),
      'not found'
    )
    expectServerError(
      await asUser(attacker.owner, () =>
        resendInvitationAction({
          restaurantId: attacker.restaurant.id,
          invitationId: invited.data.id
        })
      ),
      'not found'
    )
  })

  test('getMembers rejects an unknown role filter', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectValidationError(
      await asUser(ws.owner, () =>
        getMembersAction({
          restaurantId: ws.restaurant.id,
          page: 1,
          limit: 20,
          // @ts-expect-error unknown roles must fail validation, not reach SQL
          filters: { role: ['superadmin'] }
        })
      )
    )
  })

  test('getMembers filters by a valid role', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const list = await asUser(ws.owner, () =>
      getMembersAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20,
        filters: { role: ['staff'] }
      })
    )
    expectData(list)
    expect(list.data[0].every(m => m.role === 'staff')).toBe(true)
    expect(list.data[0].some(m => m.userId === ws.staff.id)).toBe(true)
    expect(list.data[1]).toBe(1)
  })

  test('getMembers search matches name or email', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const byName = await asUser(ws.owner, () =>
      getMembersAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20,
        search: 'Owner'
      })
    )
    expectData(byName)
    expect(byName.data[0].every(m => m.userId === ws.owner.id)).toBe(true)
    expect(byName.data[1]).toBe(1)

    const byEmail = await asUser(ws.owner, () =>
      getMembersAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20,
        search: ws.staff.email
      })
    )
    expectData(byEmail)
    expect(byEmail.data[0].map(m => m.userId)).toEqual([ws.staff.id])
  })

  test('getMembers sorts by name, email, and role', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    const byName = await asUser(ws.owner, () =>
      getMembersAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20,
        sortBy: 'name',
        sortOrder: SortOrderEnum.ASC
      })
    )
    expectData(byName)
    expect(byName.data[0].map(m => m.name)).toEqual([
      'Test Admin',
      'Test Owner',
      'Test Staff'
    ])

    const byEmail = await asUser(ws.owner, () =>
      getMembersAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20,
        sortBy: 'email',
        sortOrder: SortOrderEnum.ASC
      })
    )
    expectData(byEmail)
    const emails = byEmail.data[0].map(m => m.email)
    expect(emails).toEqual([...emails].sort())

    const byRole = await asUser(ws.owner, () =>
      getMembersAction({
        restaurantId: ws.restaurant.id,
        page: 1,
        limit: 20,
        sortBy: 'role',
        sortOrder: SortOrderEnum.ASC
      })
    )
    expectData(byRole)
    expect(byRole.data[0].map(m => m.role)).toEqual(['owner', 'admin', 'staff'])
  })

  test('member list is restaurant-scoped', async () => {
    const a = await fx.workspace({ plan: 'pro' })
    const b = await fx.workspace({ plan: 'pro' })

    const list = await asUser(a.owner, () =>
      getMembersAction({ restaurantId: a.restaurant.id, page: 1, limit: 50 })
    )
    expectData(list)
    expect(list.data[0].every(m => m.userId !== b.owner.id)).toBe(true)
    expect(list.data[0].some(m => m.userId === a.owner.id)).toBe(true)
  })
})

describe('members invitation lifecycle and transfer targets', () => {
  const fx = new Fixtures()
  afterEach(() => fx.cleanup())

  test('cannot accept an invitation that is already accepted', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const invitee = await fx.workspace({ plan: 'pro' })

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: invitee.owner.email,
        role: 'staff'
      })
    )
    expectData(invited)

    expectData(
      await asUser(invitee.owner, () =>
        acceptInvitationAction({ token: invited.data.token })
      )
    )

    expectServerError(
      await asUser(invitee.owner, () =>
        acceptInvitationAction({ token: invited.data.token })
      ),
      'already been accepted'
    )
  })

  test('cannot cancel a non-pending invitation', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const email = `cancel-done-${Date.now()}@example.com`

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email,
        role: 'staff'
      })
    )
    expectData(invited)

    expectData(
      await asUser(ws.owner, () =>
        cancelInvitationAction({
          restaurantId: ws.restaurant.id,
          invitationId: invited.data.id
        })
      )
    )

    expectServerError(
      await asUser(ws.owner, () =>
        cancelInvitationAction({
          restaurantId: ws.restaurant.id,
          invitationId: invited.data.id
        })
      ),
      'already processed'
    )
  })

  test('getTransferTargets is owner-only and never lists the primary owner', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.admin, () =>
        getTransferTargetsAction({ restaurantId: ws.restaurant.id })
      ),
      'primary owner'
    )
    expectServerError(
      await asUser(ws.staff, () =>
        getTransferTargetsAction({ restaurantId: ws.restaurant.id })
      ),
      'primary owner'
    )

    const outsider = await fx.workspace({ plan: 'pro' })
    expectServerError(
      await asUser(outsider.owner, () =>
        getTransferTargetsAction({ restaurantId: ws.restaurant.id })
      ),
      'primary owner'
    )

    const targets = await asUser(ws.owner, () =>
      getTransferTargetsAction({ restaurantId: ws.restaurant.id })
    )
    expectData(targets)
    expect(targets.data.some(t => t.userId === ws.owner.id)).toBe(false)
    expect(targets.data.some(t => t.userId === ws.admin.id)).toBe(true)
    expect(targets.data.some(t => t.userId === ws.staff.id)).toBe(true)
  })

  test('wrong-account invite token masks the invitee email and leaks no restaurant', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const email = `secret.invitee.${Date.now()}@example.com`

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email,
        role: 'admin'
      })
    )
    expectData(invited)

    // A signed-in stranger who has the token must not learn who was invited
    // or which restaurant the invite is for.
    const stranger = await asUser(ws.staff, () =>
      getInvitationByTokenAction({ token: invited.data.token })
    )
    expectData(stranger)
    expect(stranger.data.ok).toBe(false)
    if (!stranger.data.ok && stranger.data.reason === 'wrong_account') {
      expect(stranger.data.maskedEmail).toMatch(/^s\*+@example\.com$/)
      expect(stranger.data.maskedEmail).not.toContain('secret')
      expect(stranger.data).not.toHaveProperty('invitation')
    } else {
      throw new Error(
        `Expected wrong_account, got: ${JSON.stringify(stranger.data)}`
      )
    }
  })

  test('staff and admin can leave; owner must transfer first', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectData(
      await asUser(ws.staff, () =>
        leaveRestaurantAction({ restaurantId: ws.restaurant.id })
      )
    )
    expect(await getMembership(ws.restaurant.id, ws.staff.id)).toBeFalsy()

    expectData(
      await asUser(ws.admin, () =>
        leaveRestaurantAction({ restaurantId: ws.restaurant.id })
      )
    )
    expect(await getMembership(ws.restaurant.id, ws.admin.id)).toBeFalsy()

    expectServerError(
      await asUser(ws.owner, () =>
        leaveRestaurantAction({ restaurantId: ws.restaurant.id })
      ),
      'Transfer ownership'
    )
  })

  test('admin can remove another admin; owner can too', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const extraAdmin = await fx.addMember(ws.restaurant.id, 'admin')
    const membership = await getMembership(ws.restaurant.id, extraAdmin.id)
    expect(membership).toBeTruthy()

    expectData(
      await asUser(ws.admin, () =>
        removeMemberAction({
          restaurantId: ws.restaurant.id,
          membershipId: membership!.id
        })
      )
    )

    const again = await fx.addMember(ws.restaurant.id, 'admin')
    const againMembership = await getMembership(ws.restaurant.id, again.id)
    expectData(
      await asUser(ws.owner, () =>
        removeMemberAction({
          restaurantId: ws.restaurant.id,
          membershipId: againMembership!.id
        })
      )
    )
  })

  test('changeMemberRole is a no-op when the role is already set', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const membership = await getMembership(ws.restaurant.id, ws.staff.id)
    expect(membership).toBeTruthy()

    const result = await asUser(ws.admin, () =>
      changeMemberRoleAction({
        restaurantId: ws.restaurant.id,
        membershipId: membership!.id,
        role: 'staff'
      })
    )
    expectData(result)
    expect(result.data.role).toBe('staff')
  })

  test('accept matches invite email case-insensitively', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const invitee = await fx.workspace({ plan: 'pro' })
    const mixed = invitee.owner.email
      .split('@')
      .map((part, i) => (i === 0 ? part.toUpperCase() : part))
      .join('@')

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: mixed,
        role: 'staff'
      })
    )
    expectData(invited)

    // emailValidation normalises to lowercase before storage.
    const row = await db.query.restaurantInvitationsTable.findFirst({
      where: eq(restaurantInvitationsTable.id, invited.data.id)
    })
    expect(row?.email).toBe(invitee.owner.email.toLowerCase())

    const accepted = await asUser(invitee.owner, () =>
      acceptInvitationAction({ token: invited.data.token })
    )
    expectData(accepted)
    expect(accepted.data.restaurantId).toBe(ws.restaurant.id)

    const membership = await getMembership(ws.restaurant.id, invitee.owner.id)
    expect(membership?.role).toBe('staff')
  })

  test('resend is blocked during the cooldown window', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: `cooldown-${Date.now()}@example.com`,
        role: 'staff'
      })
    )
    expectData(invited)

    expectServerError(
      await asUser(ws.owner, () =>
        resendInvitationAction({
          restaurantId: ws.restaurant.id,
          invitationId: invited.data.id
        })
      ),
      `${INVITATION_RESEND_COOLDOWN_MINUTES} minutes`
    )
  })

  test('restaurant hourly invitation cap blocks further invites', async () => {
    const now = new Date('2026-06-15T12:00:00.000Z')
    setSystemTime(now)
    const ws = await fx.workspace({ plan: 'ultimate' })

    await db.insert(restaurantInvitationSendCountsTable).values({
      restaurantId: ws.restaurant.id,
      inviteCount: MAX_INVITATIONS_PER_RESTAURANT_PER_HOUR,
      resendCount: 0,
      windowStartedAt: now
    })

    expectServerError(
      await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: `hourly-cap-${Date.now()}@example.com`,
          role: 'staff'
        })
      ),
      `${MAX_INVITATIONS_PER_RESTAURANT_PER_HOUR} invitations per hour`
    )

    setSystemTime(new Date(now.getTime() + INVITATION_HOURLY_WINDOW_MS + 1))
    expectData(
      await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: `hourly-cap-reset-${Date.now()}@example.com`,
          role: 'staff'
        })
      )
    )
  })

  test('restaurant hourly resend cap blocks further resends', async () => {
    const now = new Date('2026-06-15T12:00:00.000Z')
    setSystemTime(now)
    const ws = await fx.workspace({ plan: 'pro' })
    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: `resend-cap-${Date.now()}@example.com`,
        role: 'staff'
      })
    )
    expectData(invited)

    // Postgres NOW() ignores bun:test setSystemTime. Backdate against the pinned clock
    // so the cooldown has elapsed and the hourly cap is what blocks.
    const lastSentAt = new Date(
      now.getTime() - INVITATION_RESEND_COOLDOWN_MS - 60_000
    )
    await db.execute(
      sql`update restaurant_invitations set updated_at = ${lastSentAt.toISOString()}::timestamptz where id = ${invited.data.id}`
    )

    await db
      .insert(restaurantInvitationSendCountsTable)
      .values({
        restaurantId: ws.restaurant.id,
        inviteCount: 1,
        resendCount: MAX_INVITATION_RESENDS_PER_RESTAURANT_PER_HOUR,
        windowStartedAt: now
      })
      .onConflictDoUpdate({
        target: restaurantInvitationSendCountsTable.restaurantId,
        set: {
          inviteCount: 1,
          resendCount: MAX_INVITATION_RESENDS_PER_RESTAURANT_PER_HOUR,
          windowStartedAt: now
        }
      })

    expectServerError(
      await asUser(ws.owner, () =>
        resendInvitationAction({
          restaurantId: ws.restaurant.id,
          invitationId: invited.data.id
        })
      ),
      `${MAX_INVITATION_RESENDS_PER_RESTAURANT_PER_HOUR} invitations per hour`
    )
  })

  test('account daily invitation cap blocks further invites', async () => {
    const now = new Date('2026-06-15T12:00:00.000Z')
    setSystemTime(now)
    const ws = await fx.workspace({ plan: 'ultimate' })

    await db.insert(userInvitationInviteCountsTable).values({
      userId: ws.owner.id,
      inviteCount: MAX_INVITATIONS_PER_USER_PER_DAY,
      windowStartedAt: now
    })

    expectServerError(
      await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: `daily-cap-${Date.now()}@example.com`,
          role: 'staff'
        })
      ),
      `${MAX_INVITATIONS_PER_USER_PER_DAY} invitations per day`
    )

    setSystemTime(new Date(now.getTime() + INVITATION_DAILY_WINDOW_MS + 1))
    expectData(
      await asUser(ws.owner, () =>
        inviteMemberAction({
          restaurantId: ws.restaurant.id,
          email: `daily-cap-reset-${Date.now()}@example.com`,
          role: 'staff'
        })
      )
    )
  })
})

describe('invitation decline and transfer target edges', () => {
  const fx = new Fixtures()
  afterEach(() => {
    setSystemTime()
    return fx.cleanup()
  })

  test('declining an invitation a second time is a no-op', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const invitee = await fx.workspace({ plan: 'pro' })

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: invitee.owner.email,
        role: 'staff'
      })
    )
    expectData(invited)

    expectData(
      await asUser(invitee.owner, () =>
        declineInvitationAction({ token: invited.data.token })
      )
    )
    const again = await asUser(invitee.owner, () =>
      declineInvitationAction({ token: invited.data.token })
    )
    expectData(again)
    expect(again.data.restaurantId).toBe(ws.restaurant.id)
  })

  test('an accepted invitation cannot be declined', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const invitee = await fx.workspace({ plan: 'pro' })

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: invitee.owner.email,
        role: 'staff'
      })
    )
    expectData(invited)
    expectData(
      await asUser(invitee.owner, () =>
        acceptInvitationAction({ token: invited.data.token })
      )
    )

    expectServerError(
      await asUser(invitee.owner, () =>
        declineInvitationAction({ token: invited.data.token })
      ),
      'already been accepted'
    )
  })

  test('a revoked invitation cannot be declined', async () => {
    const ws = await fx.workspace({ plan: 'pro' })
    const invitee = await fx.workspace({ plan: 'pro' })

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: invitee.owner.email,
        role: 'staff'
      })
    )
    expectData(invited)
    expectData(
      await asUser(ws.owner, () =>
        cancelInvitationAction({
          restaurantId: ws.restaurant.id,
          invitationId: invited.data.id
        })
      )
    )

    expectServerError(
      await asUser(invitee.owner, () =>
        declineInvitationAction({ token: invited.data.token })
      ),
      'revoked'
    )
  })

  test('an expired invitation cannot be declined or resent', async () => {
    setSystemTime(new Date('2026-01-01T12:00:00.000Z'))
    const ws = await fx.workspace({ plan: 'pro' })
    const invitee = await fx.workspace({ plan: 'pro' })

    const invited = await asUser(ws.owner, () =>
      inviteMemberAction({
        restaurantId: ws.restaurant.id,
        email: invitee.owner.email,
        role: 'staff'
      })
    )
    expectData(invited)

    setSystemTime(new Date('2026-01-09T12:00:00.000Z'))

    expectServerError(
      await asUser(invitee.owner, () =>
        declineInvitationAction({ token: invited.data.token })
      ),
      'expired'
    )

    const row = await db.query.restaurantInvitationsTable.findFirst({
      where: eq(restaurantInvitationsTable.id, invited.data.id),
      columns: { status: true }
    })
    expect(row?.status).toBe('expired')

    expectServerError(
      await asUser(ws.owner, () =>
        resendInvitationAction({
          restaurantId: ws.restaurant.id,
          invitationId: invited.data.id
        })
      ),
      'expired'
    )
  })

  test('transfer targets reject an unknown restaurant', async () => {
    const ws = await fx.workspace({ plan: 'pro' })

    expectServerError(
      await asUser(ws.owner, () =>
        getTransferTargetsAction({ restaurantId: 'restaurant_missing' })
      ),
      'not found'
    )
  })
})
