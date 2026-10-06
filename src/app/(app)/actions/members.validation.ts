import { z } from 'zod'
import { ASSIGNABLE_ROLES } from '~/lib/rbac'
import { emailValidation, stringValidation } from '~/lib/validations'

/** Roles that can be assigned to a member via invite/change-role. */
export const assignableRoleSchema = z.enum(ASSIGNABLE_ROLES)

export const inviteMemberSchema = z.object({
  restaurantId: stringValidation,
  email: emailValidation,
  role: assignableRoleSchema
})

export type InviteMemberForm = z.infer<typeof inviteMemberSchema>

export const changeMemberRoleSchema = z.object({
  restaurantId: stringValidation,
  membershipId: stringValidation,
  role: assignableRoleSchema
})

export const removeMemberSchema = z.object({
  restaurantId: stringValidation,
  membershipId: stringValidation
})

export const leaveRestaurantSchema = z.object({
  restaurantId: stringValidation
})

export const invitationIdSchema = z.object({
  restaurantId: stringValidation,
  invitationId: stringValidation
})

export const transferOwnershipSchema = z.object({
  restaurantId: stringValidation,
  newOwnerUserId: stringValidation,
  confirmation: z.literal('TRANSFER', {
    error: 'Type TRANSFER to confirm.'
  })
})
