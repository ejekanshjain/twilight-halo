'use server'

import { createId } from '@paralleldrive/cuid2'
import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  ne,
  or,
  sql
} from 'drizzle-orm'
import { start } from 'workflow/api'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import {
  restaurantInvitationStatusEnum,
  restaurantUserRoleEnum
} from '~/db/enums'
import {
  restaurantInvitationsTable,
  restaurantUsersTable,
  restaurantsTable,
  usersTable
} from '~/db/schema'
import { env } from '~/env'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { MAX_FILTER_VALUES } from '~/lib/constants'
import { sendInvitationEmail } from '~/lib/email-service'
import { AppError, AppErrorCode } from '~/lib/errors'
import {
  assertInvitationResendCooldown,
  assertPaidPlanForInvitations,
  claimRestaurantInvitationResendSlot,
  claimRestaurantInvitationSlot,
  claimUserInvitationSlot
} from '~/lib/invitation-limits'
import { assertCanJoinStaff, assertStaffQuota } from '~/lib/plan-limits'
import {
  assertCanManageRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { likeContains } from '~/lib/search'
import { siteConfig } from '~/lib/siteConfig'
import { optionalStringValidation, stringValidation } from '~/lib/validations'
import {
  changeMemberRoleSchema,
  invitationIdSchema,
  inviteMemberSchema,
  leaveRestaurantSchema,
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

export const getMembersAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'email', 'role', 'createdAt']),
      search: optionalStringValidation,
      filters: z
        .object({
          role: z
            .array(z.enum(restaurantUserRoleEnum.enumValues))
            .max(MAX_FILTER_VALUES)
            .optional()
        })
        .optional()
    })
  )
  .action(
    withWideEvent(
      'getMembersAction',
      async ({ parsedInput, ctx: { user } }) => {
        const {
          restaurantId,
          page,
          limit,
          sortBy,
          sortOrder,
          search,
          filters
        } = parsedInput

        await assertMember(restaurantId, user.id)

        const where = and(
          eq(restaurantUsersTable.restaurantId, restaurantId),
          search
            ? or(
                ilike(usersTable.name, likeContains(search)),
                ilike(usersTable.email, likeContains(search))
              )
            : undefined,
          filters?.role && filters.role.length > 0
            ? inArray(restaurantUsersTable.role, filters.role)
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
            .innerJoin(
              usersTable,
              eq(restaurantUsersTable.userId, usersTable.id)
            )
            .where(where)
            .limit(limit)
            .offset((page - 1) * limit)
            .orderBy(
              sortOrder === SortOrderEnum.ASC
                ? asc(sortColumn)
                : desc(sortColumn),
              asc(usersTable.name)
            ),
          db
            .select({ count: count() })
            .from(restaurantUsersTable)
            .innerJoin(
              usersTable,
              eq(restaurantUsersTable.userId, usersTable.id)
            )
            .where(where)
        ])

        const ownerId = restaurant?.ownerId ?? null
        const enriched = rows.map(row => ({
          ...row,
          isOwner: ownerId !== null && row.userId === ownerId,
          isSelf: row.userId === user.id
        }))

        return [enriched, total[0]?.count || 0] as const
      }
    )
  )

export const getInvitationsAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['email', 'role', 'createdAt']),
      search: optionalStringValidation,
      filters: z
        .object({
          status: z
            .array(z.enum(restaurantInvitationStatusEnum.enumValues))
            .max(MAX_FILTER_VALUES)
            .optional()
        })
        .optional()
    })
  )
  .action(
    withWideEvent(
      'getInvitationsAction',
      async ({ parsedInput, ctx: { user } }) => {
        const {
          restaurantId,
          page,
          limit,
          sortBy,
          sortOrder,
          search,
          filters
        } = parsedInput

        await assertCanManageRestaurant(restaurantId, user.id)

        // Bind the instant through the column's driver mapping. A bare Date in
        // a raw fragment is sent unmapped, which postgres-js rejects even
        // though PGlite accepts it.
        const now = sql.param(new Date(), restaurantInvitationsTable.expiresAt)
        const effectiveStatus = sql<
          typeof restaurantInvitationsTable.$inferSelect.status
        >`case
          when ${restaurantInvitationsTable.status} = 'pending'
            and ${restaurantInvitationsTable.expiresAt} <= ${now}
          then 'expired'::restaurant_invitation_status_enum
          else ${restaurantInvitationsTable.status}
        end`

        const where = and(
          eq(restaurantInvitationsTable.restaurantId, restaurantId),
          search
            ? ilike(restaurantInvitationsTable.email, likeContains(search))
            : undefined,
          filters?.status && filters.status.length > 0
            ? inArray(effectiveStatus, filters.status)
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
              status: effectiveStatus.as('status'),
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
              sortOrder === SortOrderEnum.ASC
                ? asc(sortColumn)
                : desc(sortColumn)
            ),
          db
            .select({ count: count() })
            .from(restaurantInvitationsTable)
            .where(where)
        ])

        return [rows, total[0]?.count || 0] as const
      }
    )
  )

export const inviteMemberAction = authActionClient
  .inputSchema(inviteMemberSchema)
  .action(
    withWideEvent(
      'inviteMemberAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { restaurantId, email, role } = parsedInput

        if (email === user.email.toLowerCase()) {
          throw new AppError(
            AppErrorCode.FORBIDDEN,
            'You cannot invite yourself.'
          )
        }

        await assertCanManageRestaurant(restaurantId, user.id)

        const restaurant = await db.query.restaurantsTable.findFirst({
          where: eq(restaurantsTable.id, restaurantId),
          columns: { id: true, name: true, ownerId: true }
        })

        if (!restaurant) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
        }

        await assertPaidPlanForInvitations(restaurantId)
        await assertStaffQuota(restaurantId)

        const existingUser = await db.query.usersTable.findFirst({
          where: eq(usersTable.email, email),
          columns: { id: true }
        })

        if (existingUser) {
          const existingMembership =
            await db.query.restaurantUsersTable.findFirst({
              where: and(
                eq(restaurantUsersTable.restaurantId, restaurantId),
                eq(restaurantUsersTable.userId, existingUser.id)
              ),
              columns: { id: true }
            })

          if (existingMembership) {
            throw new AppError(
              AppErrorCode.CONFLICT,
              'This user is already a member of the restaurant.'
            )
          }
        }

        const existingInvite =
          await db.query.restaurantInvitationsTable.findFirst({
            where: and(
              eq(restaurantInvitationsTable.restaurantId, restaurantId),
              eq(restaurantInvitationsTable.email, email),
              eq(restaurantInvitationsTable.status, 'pending')
            ),
            columns: { id: true }
          })

        if (existingInvite) {
          throw new AppError(
            AppErrorCode.CONFLICT,
            'A pending invitation already exists for this email.'
          )
        }

        await claimRestaurantInvitationSlot(restaurantId)
        await claimUserInvitationSlot(user.id)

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
          throw new AppError(
            AppErrorCode.INTERNAL,
            'Failed to create invitation.'
          )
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
      }
    )
  )

export const resendInvitationAction = authActionClient
  .inputSchema(invitationIdSchema)
  .action(
    withWideEvent(
      'resendInvitationAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { restaurantId, invitationId } = parsedInput

        await assertCanManageRestaurant(restaurantId, user.id)
        await assertPaidPlanForInvitations(restaurantId)

        const invitation = await db.query.restaurantInvitationsTable.findFirst({
          where: and(
            eq(restaurantInvitationsTable.id, invitationId),
            eq(restaurantInvitationsTable.restaurantId, restaurantId)
          )
        })

        if (!invitation) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Invitation not found.')
        }

        if (invitation.status === 'accepted') {
          throw new AppError(
            AppErrorCode.CONFLICT,
            'This invitation has already been accepted.'
          )
        }
        if (invitation.status === 'revoked') {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'This invitation was revoked. Create a new invitation if you want to invite this person again.'
          )
        }
        if (invitation.status === 'declined') {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'This invitation was declined. Create a new invitation if you want to invite this person again.'
          )
        }
        if (invitation.status === 'expired') {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'This invitation has expired. Create a new invitation if you want to invite this person again.'
          )
        }
        if (invitation.status !== 'pending') {
          throw new AppError(
            AppErrorCode.FORBIDDEN,
            'Only pending invitations can be resent.'
          )
        }

        if (invitation.role === 'owner') {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'Owner invitations cannot be resent. Ask the restaurant owner to create a new invitation with the correct role.'
          )
        }

        assertInvitationResendCooldown(invitation.updatedAt)

        const restaurant = await db.query.restaurantsTable.findFirst({
          where: eq(restaurantsTable.id, restaurantId),
          columns: { name: true }
        })

        if (!restaurant) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
        }

        await claimRestaurantInvitationResendSlot(restaurantId)

        const expiresAt = new Date(Date.now() + INVITATION_TTL_MS)
        const token = createId() + createId()

        const [updated] = await db
          .update(restaurantInvitationsTable)
          .set({
            token,
            expiresAt,
            invitedById: user.id
          })
          .where(
            and(
              eq(restaurantInvitationsTable.id, invitationId),
              eq(restaurantInvitationsTable.restaurantId, restaurantId),
              eq(restaurantInvitationsTable.status, 'pending')
            )
          )
          .returning()

        if (!updated) {
          throw new AppError(
            AppErrorCode.INTERNAL,
            'Failed to resend invitation.'
          )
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
      }
    )
  )

export const cancelInvitationAction = authActionClient
  .inputSchema(invitationIdSchema)
  .action(
    withWideEvent(
      'cancelInvitationAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { restaurantId, invitationId } = parsedInput

        await assertCanManageRestaurant(restaurantId, user.id)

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
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'Invitation not found or already processed.'
          )
        }

        return updated
      }
    )
  )

export const changeMemberRoleAction = authActionClient
  .inputSchema(changeMemberRoleSchema)
  .action(
    withWideEvent(
      'changeMemberRoleAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { restaurantId, membershipId, role } = parsedInput

        await assertCanManageRestaurant(restaurantId, user.id)

        const target = await db.query.restaurantUsersTable.findFirst({
          where: and(
            eq(restaurantUsersTable.id, membershipId),
            eq(restaurantUsersTable.restaurantId, restaurantId)
          )
        })

        if (!target) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Member not found.')
        }

        const restaurant = await db.query.restaurantsTable.findFirst({
          where: eq(restaurantsTable.id, restaurantId),
          columns: { ownerId: true }
        })

        if (!restaurant) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
        }

        if (target.userId === restaurant.ownerId) {
          throw new AppError(
            AppErrorCode.FORBIDDEN,
            "You cannot change the owner's role. Transfer ownership to another member first."
          )
        }

        if (target.role === role) {
          return target
        }

        if (target.userId === user.id) {
          throw new AppError(
            AppErrorCode.FORBIDDEN,
            'You cannot change your own role. Ask the owner to change it.'
          )
        }

        const [updated] = await db
          .update(restaurantUsersTable)
          .set({ role })
          .where(eq(restaurantUsersTable.id, membershipId))
          .returning()

        if (!updated) {
          throw new AppError(
            AppErrorCode.INTERNAL,
            'Failed to update member role.'
          )
        }

        return updated
      }
    )
  )

export const removeMemberAction = authActionClient
  .inputSchema(removeMemberSchema)
  .action(
    withWideEvent(
      'removeMemberAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { restaurantId, membershipId } = parsedInput

        await assertCanManageRestaurant(restaurantId, user.id)

        return db.transaction(async tx => {
          const [restaurant] = await tx
            .select({ ownerId: restaurantsTable.ownerId })
            .from(restaurantsTable)
            .where(eq(restaurantsTable.id, restaurantId))
            .for('update')
            .limit(1)

          if (!restaurant) {
            throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
          }

          const [target] = await tx
            .select()
            .from(restaurantUsersTable)
            .where(
              and(
                eq(restaurantUsersTable.id, membershipId),
                eq(restaurantUsersTable.restaurantId, restaurantId)
              )
            )
            .for('update')
            .limit(1)

          if (!target) {
            throw new AppError(AppErrorCode.NOT_FOUND, 'Member not found.')
          }

          if (target.userId === restaurant.ownerId) {
            throw new AppError(
              AppErrorCode.FORBIDDEN,
              'You cannot remove the primary owner. Transfer ownership to another member first.'
            )
          }

          const [deleted] = await tx
            .delete(restaurantUsersTable)
            .where(eq(restaurantUsersTable.id, membershipId))
            .returning()

          if (!deleted) {
            throw new AppError(
              AppErrorCode.INTERNAL,
              'Failed to remove member.'
            )
          }

          return deleted
        })
      }
    )
  )

/**
 * Any non-owner member can leave on their own. Owners must transfer
 * ownership first. Staff use this from the restaurant switcher.
 */
export const leaveRestaurantAction = authActionClient
  .inputSchema(leaveRestaurantSchema)
  .action(
    withWideEvent(
      'leaveRestaurantAction',
      async ({ parsedInput: { restaurantId }, ctx: { user } }) => {
        await assertMember(restaurantId, user.id)

        return db.transaction(async tx => {
          const [restaurant] = await tx
            .select({ ownerId: restaurantsTable.ownerId })
            .from(restaurantsTable)
            .where(eq(restaurantsTable.id, restaurantId))
            .limit(1)

          if (!restaurant) {
            throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
          }

          if (restaurant.ownerId === user.id) {
            throw new AppError(
              AppErrorCode.FORBIDDEN,
              'Transfer ownership to another member before you leave.'
            )
          }

          const [deleted] = await tx
            .delete(restaurantUsersTable)
            .where(
              and(
                eq(restaurantUsersTable.restaurantId, restaurantId),
                eq(restaurantUsersTable.userId, user.id)
              )
            )
            .returning()

          if (!deleted) {
            throw new AppError(
              AppErrorCode.NOT_FOUND,
              'You are not a member of this restaurant.'
            )
          }

          return deleted
        })
      }
    )
  )

export const getInvitationByTokenAction = authActionClient
  .inputSchema(z.object({ token: stringValidation }))
  .action(
    withWideEvent(
      'getInvitationByTokenAction',
      async ({ parsedInput: { token }, ctx: { user } }) => {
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

        let status:
          'pending' | 'accepted' | 'revoked' | 'expired' | 'declined' =
          invitation.status
        if (
          status === 'pending' &&
          invitation.expiresAt.getTime() <= Date.now()
        ) {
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
      }
    )
  )

export const acceptInvitationAction = authActionClient
  .inputSchema(z.object({ token: stringValidation }))
  .action(
    withWideEvent(
      'acceptInvitationAction',
      async ({ parsedInput: { token }, ctx: { user } }) => {
        const invitation = await db.query.restaurantInvitationsTable.findFirst({
          where: eq(restaurantInvitationsTable.token, token)
        })

        if (!invitation) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Invitation not found.')
        }

        if (invitation.status === 'accepted') {
          throw new AppError(
            AppErrorCode.CONFLICT,
            'This invitation has already been accepted.'
          )
        }

        if (invitation.status === 'revoked') {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'This invitation has been revoked.'
          )
        }

        if (invitation.status === 'declined') {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'This invitation has been declined.'
          )
        }

        if (
          invitation.status === 'expired' ||
          invitation.expiresAt.getTime() <= Date.now()
        ) {
          await db
            .update(restaurantInvitationsTable)
            .set({ status: 'expired' })
            .where(eq(restaurantInvitationsTable.id, invitation.id))
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'This invitation has expired.'
          )
        }

        if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'This invitation was sent to a different email address. Please sign in with that email.'
          )
        }

        if (invitation.role === 'owner') {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'This invitation is no longer valid. Ask the restaurant owner to resend it.'
          )
        }

        await assertCanJoinStaff(invitation.restaurantId)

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
          throw new AppError(
            AppErrorCode.INTERNAL,
            'Failed to accept invitation.'
          )
        }

        return {
          restaurantId: invitation.restaurantId
        }
      }
    )
  )

export const declineInvitationAction = authActionClient
  .inputSchema(z.object({ token: stringValidation }))
  .action(
    withWideEvent(
      'declineInvitationAction',
      async ({ parsedInput: { token }, ctx: { user } }) => {
        const invitation = await db.query.restaurantInvitationsTable.findFirst({
          where: eq(restaurantInvitationsTable.token, token)
        })

        if (!invitation) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Invitation not found.')
        }

        if (user.email.toLowerCase() !== invitation.email.toLowerCase()) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'This invitation was sent to a different email address. Please sign in with that email.'
          )
        }

        if (invitation.status === 'accepted') {
          throw new AppError(
            AppErrorCode.CONFLICT,
            'This invitation has already been accepted.'
          )
        }

        if (invitation.status === 'revoked') {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'This invitation has been revoked.'
          )
        }

        if (invitation.status === 'declined') {
          return { restaurantId: invitation.restaurantId }
        }

        if (
          invitation.status === 'expired' ||
          invitation.expiresAt.getTime() <= Date.now()
        ) {
          await db
            .update(restaurantInvitationsTable)
            .set({ status: 'expired' })
            .where(eq(restaurantInvitationsTable.id, invitation.id))
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'This invitation has expired.'
          )
        }

        const [updated] = await db
          .update(restaurantInvitationsTable)
          .set({ status: 'declined' })
          .where(
            and(
              eq(restaurantInvitationsTable.id, invitation.id),
              eq(restaurantInvitationsTable.status, 'pending')
            )
          )
          .returning()

        if (!updated) {
          throw new AppError(
            AppErrorCode.CONFLICT,
            'This invitation is no longer pending.'
          )
        }

        return { restaurantId: invitation.restaurantId }
      }
    )
  )

export const getTransferTargetsAction = authActionClient
  .inputSchema(z.object({ restaurantId: stringValidation }))
  .action(
    withWideEvent(
      'getTransferTargetsAction',
      async ({ parsedInput: { restaurantId }, ctx: { user } }) => {
        const restaurant = await db.query.restaurantsTable.findFirst({
          where: eq(restaurantsTable.id, restaurantId),
          columns: { ownerId: true }
        })

        if (!restaurant) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
        }

        if (restaurant.ownerId !== user.id) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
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
      }
    )
  )

export const transferOwnershipAction = authActionClient
  .inputSchema(transferOwnershipSchema)
  .action(
    withWideEvent(
      'transferOwnershipAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { restaurantId, newOwnerUserId } = parsedInput

        if (newOwnerUserId === user.id) {
          throw new AppError(
            AppErrorCode.FORBIDDEN,
            'You are already the owner.'
          )
        }

        const result = await db.transaction(async tx => {
          const [restaurant] = await tx
            .select({
              id: restaurantsTable.id,
              ownerId: restaurantsTable.ownerId,
              name: restaurantsTable.name
            })
            .from(restaurantsTable)
            .where(eq(restaurantsTable.id, restaurantId))
            .for('update')
            .limit(1)

          if (!restaurant) {
            throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
          }

          if (restaurant.ownerId !== user.id) {
            throw new AppError(
              AppErrorCode.FORBIDDEN,
              'Only the restaurant owner can transfer ownership.'
            )
          }

          const memberships = await tx
            .select()
            .from(restaurantUsersTable)
            .where(
              and(
                eq(restaurantUsersTable.restaurantId, restaurantId),
                inArray(restaurantUsersTable.userId, [
                  restaurant.ownerId,
                  newOwnerUserId
                ])
              )
            )
            .for('update')

          const currentOwnerMembership = memberships.find(
            row => row.userId === restaurant.ownerId
          )
          const targetMembership = memberships.find(
            row => row.userId === newOwnerUserId
          )

          if (!currentOwnerMembership) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              'Current owner membership is missing. Contact support before transferring ownership.'
            )
          }

          if (!targetMembership) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              'The selected user is not a member of this restaurant. Invite them first.'
            )
          }

          const [promoted] = await tx
            .update(restaurantUsersTable)
            .set({ role: 'owner' })
            .where(eq(restaurantUsersTable.id, targetMembership.id))
            .returning({ id: restaurantUsersTable.id })

          if (!promoted) {
            throw new AppError(
              AppErrorCode.INTERNAL,
              'Failed to promote the new owner.'
            )
          }

          const [demoted] = await tx
            .update(restaurantUsersTable)
            .set({ role: 'admin' })
            .where(eq(restaurantUsersTable.id, currentOwnerMembership.id))
            .returning({ id: restaurantUsersTable.id })

          if (!demoted) {
            throw new AppError(
              AppErrorCode.INTERNAL,
              'Failed to demote the previous owner.'
            )
          }

          const [updatedRestaurant] = await tx
            .update(restaurantsTable)
            .set({ ownerId: newOwnerUserId, updatedAt: new Date() })
            .where(
              and(
                eq(restaurantsTable.id, restaurantId),
                eq(restaurantsTable.ownerId, restaurant.ownerId)
              )
            )
            .returning({ id: restaurantsTable.id })

          if (!updatedRestaurant) {
            throw new AppError(
              AppErrorCode.INTERNAL,
              'Failed to transfer ownership. Please try again.'
            )
          }

          return {
            restaurantId,
            newOwnerUserId,
            restaurantName: restaurant.name
          }
        })

        return result
      }
    )
  )
