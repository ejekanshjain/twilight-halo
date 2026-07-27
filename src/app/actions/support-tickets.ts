'use server'

import { and, asc, count, desc, eq, ilike, inArray, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import {
  supportTicketMessagesTable,
  supportTicketsTable,
  usersTable
} from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { authActionClient } from '~/lib/safe-action'
import {
  addSupportTicketMessageSchema,
  createSupportTicketSchema,
  updateSupportTicketStatusSchema
} from './support-tickets.validation'

const listSupportTicketsSchema = z.object({
  ...getPaginationSchema(),
  ...getSortSchema([
    'ticketNumber',
    'subject',
    'status',
    'priority',
    'createdAt',
    'resolvedAt'
  ]),
  search: z.string().trim().optional(),
  filters: z
    .object({
      status: z.array(z.string()).optional(),
      priority: z.array(z.string()).optional()
    })
    .optional()
})

const ticketSelect = {
  id: supportTicketsTable.id,
  ticketNumber: supportTicketsTable.ticketNumber,
  subject: supportTicketsTable.subject,
  status: supportTicketsTable.status,
  priority: supportTicketsTable.priority,
  createdAt: supportTicketsTable.createdAt,
  resolvedAt: supportTicketsTable.resolvedAt,
  userId: supportTicketsTable.userId,
  userEmail: usersTable.email,
  userName: usersTable.name
}

export const getMySupportTicketsAction = authActionClient
  .inputSchema(listSupportTicketsSchema)
  .action(
    async ({
      parsedInput: { page, limit, sortBy, sortOrder, search, filters },
      ctx
    }) => {
      const where = and(
        eq(supportTicketsTable.userId, ctx.user.id),
        search
          ? or(
              ilike(supportTicketsTable.ticketNumber, `%${search}%`),
              ilike(supportTicketsTable.subject, `%${search}%`)
            )
          : undefined,
        filters?.status?.length
          ? inArray(supportTicketsTable.status, filters.status as any[])
          : undefined,
        filters?.priority?.length
          ? inArray(supportTicketsTable.priority, filters.priority as any[])
          : undefined
      )

      const [results, total] = await Promise.all([
        db
          .select(ticketSelect)
          .from(supportTicketsTable)
          .leftJoin(usersTable, eq(supportTicketsTable.userId, usersTable.id))
          .where(where)
          .limit(limit)
          .offset((page - 1) * limit)
          .orderBy(
            sortOrder === SortOrderEnum.ASC
              ? asc(supportTicketsTable[sortBy || 'createdAt'])
              : desc(supportTicketsTable[sortBy || 'createdAt'])
          ),
        db.select({ count: count() }).from(supportTicketsTable).where(where)
      ])

      return [results, total[0]?.count || 0] as const
    }
  )

export const getAdminSupportTicketsAction = authActionClient
  .inputSchema(listSupportTicketsSchema)
  .action(
    async ({
      parsedInput: { page, limit, sortBy, sortOrder, search, filters },
      ctx
    }) => {
      if (!ctx.isAdmin)
        throw new Error('You do not have permission to do this.')

      const where = and(
        search
          ? or(
              ilike(supportTicketsTable.ticketNumber, `%${search}%`),
              ilike(supportTicketsTable.subject, `%${search}%`),
              ilike(usersTable.email, `%${search}%`),
              ilike(usersTable.name, `%${search}%`)
            )
          : undefined,
        filters?.status?.length
          ? inArray(supportTicketsTable.status, filters.status as any[])
          : undefined,
        filters?.priority?.length
          ? inArray(supportTicketsTable.priority, filters.priority as any[])
          : undefined
      )

      const [results, total] = await Promise.all([
        db
          .select(ticketSelect)
          .from(supportTicketsTable)
          .leftJoin(usersTable, eq(supportTicketsTable.userId, usersTable.id))
          .where(where)
          .limit(limit)
          .offset((page - 1) * limit)
          .orderBy(
            sortOrder === SortOrderEnum.ASC
              ? asc(supportTicketsTable[sortBy || 'createdAt'])
              : desc(supportTicketsTable[sortBy || 'createdAt'])
          ),
        db
          .select({ count: count() })
          .from(supportTicketsTable)
          .leftJoin(usersTable, eq(supportTicketsTable.userId, usersTable.id))
          .where(where)
      ])

      return [results, total[0]?.count || 0] as const
    }
  )

export const getSupportTicketDetailsAction = authActionClient
  .inputSchema(z.string().trim().min(1))
  .action(async ({ parsedInput: ticketId, ctx }) => {
    const [ticket] = await db
      .select(ticketSelect)
      .from(supportTicketsTable)
      .leftJoin(usersTable, eq(supportTicketsTable.userId, usersTable.id))
      .where(eq(supportTicketsTable.id, ticketId))

    if (!ticket) throw new Error('Support ticket not found.')
    if (!ctx.isAdmin && ticket.userId !== ctx.user.id) {
      throw new Error('You do not have access to this support ticket.')
    }

    const messages = await db
      .select({
        id: supportTicketMessagesTable.id,
        ticketId: supportTicketMessagesTable.ticketId,
        userId: supportTicketMessagesTable.userId,
        message: supportTicketMessagesTable.message,
        isAdmin: supportTicketMessagesTable.isAdmin,
        createdAt: supportTicketMessagesTable.createdAt,
        userName: usersTable.name,
        userEmail: usersTable.email
      })
      .from(supportTicketMessagesTable)
      .leftJoin(
        usersTable,
        eq(supportTicketMessagesTable.userId, usersTable.id)
      )
      .where(eq(supportTicketMessagesTable.ticketId, ticketId))
      .orderBy(asc(supportTicketMessagesTable.createdAt))

    return { ticket, messages }
  })

export const createSupportTicketAction = authActionClient
  .inputSchema(createSupportTicketSchema)
  .action(async ({ parsedInput, ctx }) => {
    const [ticket] = await db
      .insert(supportTicketsTable)
      .values({
        userId: ctx.user.id,
        subject: parsedInput.subject,
        priority: parsedInput.priority,
        status: 'open'
      })
      .returning()

    if (!ticket) throw new Error('Failed to create support ticket.')

    await db.insert(supportTicketMessagesTable).values({
      ticketId: ticket.id,
      userId: ctx.user.id,
      message: parsedInput.message,
      isAdmin: false
    })

    return ticket
  })

export const addSupportTicketMessageAction = authActionClient
  .inputSchema(addSupportTicketMessageSchema)
  .action(async ({ parsedInput, ctx }) => {
    const ticket = await db.query.supportTicketsTable.findFirst({
      where: eq(supportTicketsTable.id, parsedInput.ticketId),
      columns: { id: true, userId: true, status: true }
    })

    if (!ticket) throw new Error('Support ticket not found.')
    if (!ctx.isAdmin && ticket.userId !== ctx.user.id) {
      throw new Error('You do not have access to this support ticket.')
    }
    if (!ctx.isAdmin && ['closed', 'resolved'].includes(ticket.status)) {
      throw new Error(
        'Resolved or closed support tickets cannot receive customer messages.'
      )
    }

    const [message] = await db
      .insert(supportTicketMessagesTable)
      .values({
        ticketId: ticket.id,
        userId: ctx.user.id,
        message: parsedInput.message,
        isAdmin: ctx.isAdmin
      })
      .returning()

    if (ctx.isAdmin) {
      await db
        .update(supportTicketsTable)
        .set({
          status: 'waiting_customer',
          resolvedAt: null,
          updatedAt: new Date()
        })
        .where(eq(supportTicketsTable.id, ticket.id))
    } else if (ticket.status === 'waiting_customer') {
      await db
        .update(supportTicketsTable)
        .set({
          status: 'in_progress',
          updatedAt: new Date()
        })
        .where(eq(supportTicketsTable.id, ticket.id))
    }

    return message
  })

export const updateSupportTicketStatusAction = authActionClient
  .inputSchema(updateSupportTicketStatusSchema)
  .action(async ({ parsedInput, ctx }) => {
    if (!ctx.isAdmin) throw new Error('You do not have permission to do this.')

    const [ticket] = await db
      .update(supportTicketsTable)
      .set({
        status: parsedInput.status,
        resolvedAt: ['resolved', 'closed'].includes(parsedInput.status)
          ? new Date()
          : null,
        updatedAt: new Date()
      })
      .where(eq(supportTicketsTable.id, parsedInput.ticketId))
      .returning()

    return ticket
  })
