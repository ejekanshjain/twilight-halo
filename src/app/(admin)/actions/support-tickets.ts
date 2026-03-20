/**
 * @fileoverview Server actions for managing support tickets.
 *
 * Provides admin endpoints for querying support tickets with pagination,
 * search, sorting, and filtering by status and priority.
 *
 * @module app/(admin)/actions/support-tickets
 */

'use server'

import { and, asc, count, desc, eq, ilike, inArray, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { supportTicketsTable, usersTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { adminActionClient } from '~/lib/safe-action'

/**
 * Fetches paginated support tickets with user information.
 *
 * **Searchable Fields:**
 * - Ticket number (unique identifier)
 * - Subject
 * - User email
 * - User name
 *
 * **Filterable Fields:**
 * - status: Ticket status (open, in_progress, waiting, resolved, closed)
 * - priority: Ticket priority (low, medium, high, urgent)
 *
 * **Sortable Fields:**
 * - ticketNumber: Unique ticket identifier
 * - subject: Ticket subject
 * - status: Current status
 * - priority: Urgency level
 * - createdAt: Creation date
 * - resolvedAt: Resolution date
 *
 * @returns [tickets, totalCount] - Array of support ticket objects with user details and total count
 */
export const getSupportTickets = adminActionClient
  .inputSchema(
    z.object({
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
  )
  .action(
    async ({
      parsedInput: { page, limit, sortBy, sortOrder, search, filters }
    }) => {
      const query = db
        .select({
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
        })
        .from(supportTicketsTable)
        .leftJoin(usersTable, eq(supportTicketsTable.userId, usersTable.id))

      const where = and(
        search
          ? or(
              ilike(supportTicketsTable.ticketNumber, `%${search}%`),
              ilike(supportTicketsTable.subject, `%${search}%`),
              ilike(usersTable.email, `%${search}%`),
              ilike(usersTable.name, `%${search}%`)
            )
          : undefined,
        filters?.status && filters.status.length > 0
          ? inArray(supportTicketsTable.status, filters.status as any[])
          : undefined,
        filters?.priority && filters.priority.length > 0
          ? inArray(supportTicketsTable.priority, filters.priority as any[])
          : undefined
      )

      const [results, total] = await Promise.all([
        query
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
