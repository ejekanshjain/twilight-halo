'use server'

import { createId } from '@paralleldrive/cuid2'
import { and, asc, count, desc, eq, ilike, inArray, ne, or } from 'drizzle-orm'
import { start } from 'workflow/api'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import {
  restaurantInvitationsTable,
  restaurantUsersTable,
  restaurantsTable,
  usersTable
} from '~/db/schema'
import { env } from '~/env'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { sendInvitationEmail } from '~/lib/email-service'
import { assertStaffQuota } from '~/lib/plan-limits'
import { authActionClient } from '~/lib/safe-action'
import { siteConfig } from '~/lib/siteConfig'
import { stringValidation } from '~/lib/validations'
import {
  changeMemberRoleSchema,
  invitationIdSchema,
  inviteMemberSchema,
  removeMemberSchema,
  transferOwnershipSchema
} from './members.validation'

const INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000

/**
 * Mask an email for display to a user who isn't the intended recipient.
 * "jane.doe@example.com" -> "j***@example.com". Enough hint for the real
 * recipient to recognize the account, but doesn't disclose the full PII.
 */
function maskEmail(email: string) {
  const at = email.indexOf('@')
  if (at <= 0) return '***'
  const local = email.slice(0, at)
  const domain = email.slice(at + 1)
  const head = local.slice(0, 1)
  return `${head}${'*'.repeat(Math.max(local.length - 1, 1))}@${domain}`
}

async function assertCanManageMembers(restaurantId: string, userId: string) {
  const membership = await db.query.restaurantUsersTable.findFirst({
    where: and(
      eq(restaurantUsersTable.restaurantId, restaurantId),
      eq(restaurantUsersTable.userId, userId),
      inArray(restaurantUsersTable.role, ['owner', 'admin'])
    ),
    columns: { id: true, role: true }
  })
  if (!membership) {
    throw new Error('Only owners and admins can manage members.')
  }
  return membership
}

async function assertMember(restaurantId: string, userId: string) {
  const membership = await db.query.restaurantUsersTable.findFirst({
    where: and(
      eq(restaurantUsersTable.restaurantId, restaurantId),
      eq(restaurantUsersTable.userId, userId)
    ),
    columns: { id: true, role: true }
  })
  if (!membership) {
    throw new Error('You do not have access to this restaurant.')
  }
  return membership
}

export const getMembersAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'email', 'role', 'createdAt']),
      search: z.string().trim().optional(),
      filters: z
        .object({
          role: z.array(z.string()).optional()
        })
        .optional()
    })
  )
  .action(async ({ parsedInput, ctx: { user } }) => {
    const { restaurantId, page, limit, sortBy, sortOrder, search, filters } =
      parsedInput

    await assertMember(restaurantId, user.id)

    const where = and(
      eq(restaurantUsersTable.restaurantId, restaurantId),
      search
        ? or(
            ilike(usersTable.name, `%${search}%`),
            ilike(usersTable.email, `%${search}%`)
          )
        : undefined,
      filters?.role && filters.role.length > 0
        ? inArray(restaurantUsersTable.role, filters.role as any)
        : undefined
    )

    const sortColumn = (() => {
      switch (sortBy) {
        case 'name':
          return usersTable.name
        case 'email':
          return usersTable.email
        case 'role':
          return restaurantUsersTable.role
        case 'createdAt':
        default:
          return restaurantUsersTable.createdAt
      }
    })()

    const restaurant = await db.query.restaurantsTable.findFirst({
      where: eq(restaurantsTable.id, restaurantId),
      columns: { ownerId: true }
    })

    const [rows, total] = await Promise.all([
      db
        .select({
          id: restaurantUsersTable.id,
          userId: usersTable.id,
          name: usersTable.name,
          email: usersTable.email,
          image: usersTable.image,
          role: restaurantUsersTable.role,
          createdAt: restaurantUsersTable.createdAt
        })
        .from(restaurantUsersTable)
        .innerJoin(usersTable, eq(restaurantUsersTable.userId, usersTable.id))
        .where(where)
        .limit(limit)
        .offset((page - 1) * limit)
        .orderBy(
          sortOrder === SortOrderEnum.ASC ? asc(sortColumn) : desc(sortColumn),
          asc(usersTable.name)
        ),
      db
        .select({ count: count() })
        .from(restaurantUsersTable)
        .innerJoin(usersTable, eq(restaurantUsersTable.userId, usersTable.id))
        .where(where)
    ])

    const ownerId = restaurant?.ownerId ?? null
    const enriched = rows.map(row => ({
      ...row,
      isOwner: ownerId !== null && row.userId === ownerId,
      isSelf: row.userId === user.id
    }))

    return [enriched, total[0]?.count || 0] as const
  })

export const getInvitationsAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['email', 'role', 'createdAt']),
      search: z.string().trim().optional(),
      filters: z
        .object({
          status: z.array(z.string()).optional()
        })
        .optional()
    })
  )
  .action(async ({ parsedInput, ctx: { user } }) => {
    const { restaurantId, page, limit, sortBy, sortOrder, search, filters } =
      parsedInput

    await assertCanManageMembers(restaurantId, user.id)

    const where = and(
      eq(restaurantInvitationsTable.restaurantId, restaurantId),
      search
        ? ilike(restaurantInvitationsTable.email, `%${search}%`)
        : undefined,
      filters?.status && filters.status.length > 0
        ? inArray(restaurantInvitationsTable.status, filters.status as any)
        : undefined
    )

    const sortColumn = (() => {
      switch (sortBy) {
        case 'email':
          return restaurantInvitationsTable.email
        case 'role':
          return restaurantInvitationsTable.role
        case 'createdAt':
        default:
          return restaurantInvitationsTable.createdAt
      }
    })()

    const [rows, total] = await Promise.all([
      db
        .select({
          id: restaurantInvitationsTable.id,
          email: restaurantInvitationsTable.email,
          role: restaurantInvitationsTable.role,
          status: restaurantInvitationsTable.status,
          expiresAt: restaurantInvitationsTable.expiresAt,
          acceptedAt: restaurantInvitationsTable.acceptedAt,
          createdAt: restaurantInvitationsTable.createdAt,
          invitedByName: usersTable.name
        })
        .from(restaurantInvitationsTable)
        .leftJoin(
          usersTable,
          eq(restaurantInvitationsTable.invitedById, usersTable.id)
        )
        .where(where)
        .limit(limit)
        .offset((page - 1) * limit)
        .orderBy(
          sortOrder === SortOrderEnum.ASC ? asc(sortColumn) : desc(sortColumn)
        ),
      db
        .select({ count: count() })
        .from(restaurantInvitationsTable)
        .where(where)
    ])

    return [rows, total[0]?.count || 0] as const
  })

export const inviteMemberAction = authActionClient
  .inputSchema(inviteMemberSchema)
  .action(async ({ parsedInput, ctx: { user } }) => {
    const { restaurantId, email, role } = parsedInput

    if (email === user.email.toLowerCase()) {
      throw new Error('You cannot invite yourself.')
    }

    await assertCanManageMembers(restaurantId, user.id)

    const restaurant = await db.query.restaurantsTable.findFirst({
      where: eq(restaurantsTable.id, restaurantId),
      columns: { id: true, name: true, ownerId: true }
    })

    if (!restaurant) {
      throw new Error('Restaurant not found.')
    }

    await assertStaffQuota(restaurantId)

    const existingUser = await db.query.usersTable.findFirst({
      where: eq(usersTable.email, email),
      columns: { id: true }
    })

    if (existingUser) {
      const existingMembership = await db.query.restaurantUsersTable.findFirst({
        where: and(
          eq(restaurantUsersTable.restaurantId, restaurantId),
          eq(restaurantUsersTable.userId, existingUser.id)
        ),
        columns: { id: true }
      })

      if (existingMembership) {
        throw new Error('This user is already a member of the restaurant.')
      }
    }

    const existingInvite = await db.query.restaurantInvitationsTable.findFirst({
      where: and(
        eq(restaurantInvitationsTable.restaurantId, restaurantId),
        eq(restaurantInvitationsTable.email, email),
        eq(restaurantInvitationsTable.status, 'pending')
      ),
      columns: { id: true }
    })

    if (existingInvite) {
      throw new Error('A pending invitation already exists for this email.')
    }

    const token = createId() + createId()
    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS)

    const [invitation] = await db
      .insert(restaurantInvitationsTable)
      .values({
        restaurantId,
        email,
        role,
        token,
        invitedById: user.id,
        status: 'pending',
        expiresAt
      })
      .returning()

    if (!invitation) {
      throw new Error('Failed to create invitation.')
    }

    const inviteUrl = `${env.BETTER_AUTH_URL}/invite/${token}`

    try {
      await start(sendInvitationEmail, [
        email,
        {
          inviteUrl,
          restaurantName: restaurant.name,
          inviterName: user.name || user.email,
          role,
          companyName: siteConfig.name
        }
      ])
    } catch (err) {
      console.error('Failed to send invitation email:', err)
    }

    return invitation
  })

export const resendInvitationAction = authActionClient
  .inputSchema(invitationIdSchema)
  .action(async ({ parsedInput, ctx: { user } }) => {
    const { restaurantId, invitationId } = parsedInput

    await assertCanManageMembers(restaurantId, user.id)

    const invitation = await db.query.restaurantInvitationsTable.findFirst({
      where: and(
        eq(restaurantInvitationsTable.id, invitationId),
        eq(restaurantInvitationsTable.restaurantId, restaurantId)
      )
    })

    if (!invitation) {
      throw new Error('Invitation not found.')
    }

    if (invitation.status === 'accepted') {
      throw new Error('This invitation has already been accepted.')
    }

    if (invitation.role === 'owner') {
      throw new Error(
        'Owner invitations cannot be resent. Ask the restaurant owner to create a new invitation with the correct role.'
      )
    }

    const restaurant = await db.query.restaurantsTable.findFirst({
      where: eq(restaurantsTable.id, restaurantId),
      columns: { name: true }
    })

    if (!restaurant) {
      throw new Error('Restaurant not found.')
    }

    const expiresAt = new Date(Date.now() + INVITATION_TTL_MS)
    const token = createId() + createId()

    const [updated] = await db
      .update(restaurantInvitationsTable)
      .set({
        token,
        expiresAt,
        status: 'pending',
        invitedById: user.id
      })
      .where(eq(restaurantInvitationsTable.id, invitationId))
      .returning()

    if (!updated) {
      throw new Error('Failed to resend invitation.')
    }

    const inviteUrl = `${env.BETTER_AUTH_URL}/invite/${token}`

    try {
      await start(sendInvitationEmail, [
        invitation.email,
        {
          inviteUrl,
          restaurantName: restaurant.name,
          inviterName: user.name || user.email,
          role: invitation.role,
          companyName: siteConfig.name
        }
      ])
    } catch (err) {
      console.error('Failed to send invitation email:', err)
    }

    return updated
  })

export const cancelInvitationAction = authActionClient
  .inputSchema(invitationIdSchema)
  .action(async ({ parsedInput, ctx: { user } }) => {
    const { restaurantId, invitationId } = parsedInput

    await assertCanManageMembers(restaurantId, user.id)

    const [updated] = await db
      .update(restaurantInvitationsTable)
      .set({ status: 'revoked' })
      .where(
        and(
          eq(restaurantInvitationsTable.id, invitationId),
          eq(restaurantInvitationsTable.restaurantId, restaurantId),
          eq(restaurantInvitationsTable.status, 'pending')
        )
      )
      .returning()

    if (!updated) {
      throw new Error('Invitation not found or already processed.')
    }

    return updated
  })

export const changeMemberRoleAction = authActionClient
  .inputSchema(changeMemberRoleSchema)
  .action(async ({ parsedInput, ctx: { user } }) => {
    const { restaurantId, membershipId, role } = parsedInput

    await assertCanManageMembers(restaurantId, user.id)

    const target = await db.query.restaurantUsersTable.findFirst({
      where: and(
        eq(restaurantUsersTable.id, membershipId),
        eq(restaurantUsersTable.restaurantId, restaurantId)
      )
    })

    if (!target) {
      throw new Error('Member not found.')
    }

    const restaurant = await db.query.restaurantsTable.findFirst({
      where: eq(restaurantsTable.id, restaurantId),
      columns: { ownerId: true }
    })

    if (!restaurant) {
      throw new Error('Restaurant not found.')
    }

    if (target.userId === restaurant.ownerId) {
      throw new Error(
        "You cannot change the owner's role. Transfer ownership to another member first."
      )
    }

    if (target.role === role) {
      return target
    }

    const [updated] = await db
      .update(restaurantUsersTable)
      .set({ role })
      .where(eq(restaurantUsersTable.id, membershipId))
      .returning()

    if (!updated) {
      throw new Error('Failed to update member role.')
    }

    return updated
  })

export const removeMemberAction = authActionClient
  .inputSchema(removeMemberSchema)
  .action(async ({ parsedInput, ctx: { user } }) => {
    const { restaurantId, membershipId } = parsedInput

    await assertCanManageMembers(restaurantId, user.id)

    const target = await db.query.restaurantUsersTable.findFirst({
      where: and(
        eq(restaurantUsersTable.id, membershipId),
        eq(restaurantUsersTable.restaurantId, restaurantId)
      )
    })

    if (!target) {
      throw new Error('Member not found.')
    }

    const restaurant = await db.query.restaurantsTable.findFirst({
      where: eq(restaurantsTable.id, restaurantId),
      columns: { ownerId: true }
    })

    if (!restaurant) {
      throw new Error('Restaurant not found.')
    }

    if (target.userId === restaurant.ownerId) {
      throw new Error(
        'You cannot remove the primary owner. Transfer ownership to another member first.'
      )
    }

    if (target.userId === user.id) {
      throw new Error(
        'You cannot remove yourself. Ask another owner to remove you instead.'
      )
    }

    const [deleted] = await db
      .delete(restaurantUsersTable)
      .where(eq(restaurantUsersTable.id, membershipId))
      .returning()

    if (!deleted) {
      throw new Error('Failed to remove member.')
    }

    return deleted
  })

export const getInvitationByTokenAction = authActionClient
  .inputSchema(z.object({ token: stringValidation }))
  .action(async ({ parsedInput: { token }, ctx: { user } }) => {
    const invitation = await db.query.restaurantInvitationsTable.findFirst({
      where: eq(restaurantInvitationsTable.token, token),
      with: {
        restaurant: {
          columns: { id: true, name: true, slug: true }
        },
        invitedBy: {
          columns: { id: true, name: true, email: true }
        }
      }
    })

    if (!invitation) {
      return {
        ok: false as const,
        reason: 'not_found' as const
      }
    }

    const emailMatches =
      user.email.toLowerCase() === invitation.email.toLowerCase()

    // Don't disclose the invitee's identity, the restaurant, or the inviter
    // to anyone other than the intended recipient. Possessing the token is
    // not enough; the caller must actually be the invited account.
    if (!emailMatches) {
      return {
        ok: false as const,
        reason: 'wrong_account' as const,
        maskedEmail: maskEmail(invitation.email),
        currentUserEmail: user.email
      }
    }

    let status: 'pending' | 'accepted' | 'revoked' | 'expired' =
      invitation.status
    if (status === 'pending' && invitation.expiresAt.getTime() < Date.now()) {
      status = 'expired'
    }

    return {
      ok: true as const,
      invitation: {
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        status,
        expiresAt: invitation.expiresAt,
        restaurant: invitation.restaurant,
        invitedBy: invitation.invitedBy
      },
      currentUserEmail: user.email
    }
  })

export const acceptInvitationAction = authActionClient
  .inputSchema(z.object({ token: stringValidation }))
  .action(async ({ parsedInput: { token }, ctx: { user } }) => {
    const invitation = await db.query.restaurantInvitationsTable.findFirst({
      where: eq(restaurantInvitationsTable.token, token)
    })

    if (!invitation) {
      throw new Error('Invitation not found.')
    }

    if (invitation.status === 'accepted') {
      throw new Error('This invitation has already been accepted.')
    }

    if (invitation.status === 'revoked') {
      throw new Error('This invitation has been revoked.')
    }

    if (
      invitation.status === 'expired' ||
      invitation.expiresAt.getTime() < Date.now()
    ) {
      await db
        .update(restaurantInvitationsTable)
        .set({ status: 'expired' })
        .where(eq(restaurantInvitationsTable.id, invitation.id))
      throw new Error('This invitation has expired.')
    }

    if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
      throw new Error(
        'This invitation was sent to a different email address. Please sign in with that email.'
      )
    }

    if (invitation.role === 'owner') {
      throw new Error(
        'This invitation is no longer valid. Ask the restaurant owner to resend it.'
      )
    }

    await assertStaffQuota(invitation.restaurantId)

    const result = await db.transaction(async tx => {
      const existing = await tx.query.restaurantUsersTable.findFirst({
        where: and(
          eq(restaurantUsersTable.restaurantId, invitation.restaurantId),
          eq(restaurantUsersTable.userId, user.id)
        )
      })

      if (!existing) {
        await tx.insert(restaurantUsersTable).values({
          restaurantId: invitation.restaurantId,
          userId: user.id,
          role: invitation.role
        })
      }

      const [updated] = await tx
        .update(restaurantInvitationsTable)
        .set({
          status: 'accepted',
          acceptedAt: new Date(),
          acceptedById: user.id
        })
        .where(eq(restaurantInvitationsTable.id, invitation.id))
        .returning()

      return updated
    })

    if (!result) {
      throw new Error('Failed to accept invitation.')
    }

    return {
      restaurantId: invitation.restaurantId
    }
  })

export const getTransferTargetsAction = authActionClient
  .inputSchema(z.object({ restaurantId: stringValidation }))
  .action(async ({ parsedInput: { restaurantId }, ctx: { user } }) => {
    const restaurant = await db.query.restaurantsTable.findFirst({
      where: eq(restaurantsTable.id, restaurantId),
      columns: { ownerId: true }
    })

    if (!restaurant) {
      throw new Error('Restaurant not found.')
    }

    if (restaurant.ownerId !== user.id) {
      throw new Error(
        'Only the primary owner can transfer ownership of this restaurant.'
      )
    }

    const candidates = await db
      .select({
        membershipId: restaurantUsersTable.id,
        userId: usersTable.id,
        name: usersTable.name,
        email: usersTable.email,
        image: usersTable.image,
        role: restaurantUsersTable.role
      })
      .from(restaurantUsersTable)
      .innerJoin(usersTable, eq(restaurantUsersTable.userId, usersTable.id))
      .where(
        and(
          eq(restaurantUsersTable.restaurantId, restaurantId),
          ne(restaurantUsersTable.userId, restaurant.ownerId)
        )
      )
      .orderBy(asc(usersTable.name))

    return candidates
  })

export const transferOwnershipAction = authActionClient
  .inputSchema(transferOwnershipSchema)
  .action(async ({ parsedInput, ctx: { user } }) => {
    const { restaurantId, newOwnerUserId } = parsedInput

    if (newOwnerUserId === user.id) {
      throw new Error('You are already the owner.')
    }

    const result = await db.transaction(async tx => {
      const restaurant = await tx.query.restaurantsTable.findFirst({
        where: eq(restaurantsTable.id, restaurantId),
        columns: { id: true, ownerId: true, name: true }
      })

      if (!restaurant) {
        throw new Error('Restaurant not found.')
      }

      if (restaurant.ownerId !== user.id) {
        throw new Error('Only the restaurant owner can transfer ownership.')
      }

      const targetMembership = await tx.query.restaurantUsersTable.findFirst({
        where: and(
          eq(restaurantUsersTable.restaurantId, restaurantId),
          eq(restaurantUsersTable.userId, newOwnerUserId)
        )
      })

      if (!targetMembership) {
        throw new Error(
          'The selected user is not a member of this restaurant. Invite them first.'
        )
      }

      await tx
        .update(restaurantUsersTable)
        .set({ role: 'admin' })
        .where(
          and(
            eq(restaurantUsersTable.restaurantId, restaurantId),
            eq(restaurantUsersTable.userId, restaurant.ownerId)
          )
        )

      await tx
        .update(restaurantsTable)
        .set({ ownerId: newOwnerUserId, updatedAt: new Date() })
        .where(eq(restaurantsTable.id, restaurantId))

      await tx
        .update(restaurantUsersTable)
        .set({ role: 'owner' })
        .where(eq(restaurantUsersTable.id, targetMembership.id))

      return { restaurantId, newOwnerUserId, restaurantName: restaurant.name }
    })

    return result
  })
