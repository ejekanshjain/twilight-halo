import { z } from 'zod'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { MAX_FILTER_VALUES } from '~/lib/constants'
import { stringValidation } from '~/lib/validations'

export const supportTicketStatusSchema = z.enum([
  'open',
  'in_progress',
  'waiting_customer',
  'resolved',
  'closed'
])

export const supportTicketPrioritySchema = z.enum([
  'low',
  'medium',
  'high',
  'urgent'
])

/**
 * Omit `restaurantId` to raise an account ticket, visible only to its author
 * and platform admins. Supply it to raise a restaurant ticket, which every
 * manager of that restaurant can read and answer. An empty string is coerced
 * to null so a blank form field cannot masquerade as a restaurant id.
 */
export const createSupportTicketSchema = z.object({
  restaurantId: z
    .string()
    .trim()
    .transform(value => value || null)
    .nullish(),
  subject: stringValidation,
  priority: supportTicketPrioritySchema.default('medium'),
  message: z.string().trim().min(1, 'Message is required').max(5000)
})

export const addSupportTicketMessageSchema = z.object({
  ticketId: stringValidation,
  message: z.string().trim().min(1, 'Message is required').max(5000)
})

export const updateSupportTicketStatusSchema = z.object({
  ticketId: stringValidation,
  status: supportTicketStatusSchema
})

const listSortKeys = [
  'ticketNumber',
  'subject',
  'status',
  'priority',
  'createdAt',
  'resolvedAt'
] as const

/** Shared list shape. The admin list adds a restaurant filter on top. */
const baseListSchema = {
  ...getPaginationSchema(),
  ...getSortSchema([...listSortKeys]),
  search: z.string().trim().optional(),
  filters: z
    .object({
      status: z
        .array(supportTicketStatusSchema)
        .max(MAX_FILTER_VALUES)
        .optional(),
      priority: z
        .array(supportTicketPrioritySchema)
        .max(MAX_FILTER_VALUES)
        .optional()
    })
    .optional()
}

export const listRestaurantSupportTicketsSchema = z.object({
  restaurantId: stringValidation,
  ...baseListSchema
})

export const listAccountSupportTicketsSchema = z.object(baseListSchema)

/**
 * Sentinel for the admin restaurant filter. `inArray` cannot express IS NULL,
 * so account tickets are selected by this value instead of a restaurant id.
 */
export const ACCOUNT_TICKET_FILTER_VALUE = 'account'

export const listAdminSupportTicketsSchema = z.object({
  ...baseListSchema,
  filters: z
    .object({
      status: z
        .array(supportTicketStatusSchema)
        .max(MAX_FILTER_VALUES)
        .optional(),
      priority: z
        .array(supportTicketPrioritySchema)
        .max(MAX_FILTER_VALUES)
        .optional(),
      restaurantId: z.array(z.string()).max(MAX_FILTER_VALUES).optional()
    })
    .optional()
})

export const supportTicketIdSchema = z.object({ ticketId: stringValidation })
