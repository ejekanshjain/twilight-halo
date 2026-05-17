import { z } from 'zod'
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

export const createSupportTicketSchema = z.object({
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
