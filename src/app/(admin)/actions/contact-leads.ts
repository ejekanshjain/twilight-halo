'use server'

import { asc, count, desc, ilike, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { contactLeadsTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { adminActionClient } from '~/lib/safe-action'

export const getContactLeads = adminActionClient
  .inputSchema(
    z.object({
      ...getPaginationSchema(),
      ...getSortSchema(['createdAt', 'name', 'email']),
      search: z.string().trim().optional()
    })
  )
  .action(
    async ({ parsedInput: { page, limit, sortBy, sortOrder, search } }) => {
      const where = search
        ? or(
            ilike(contactLeadsTable.name, `%${search}%`),
            ilike(contactLeadsTable.email, `%${search}%`),
            ilike(contactLeadsTable.subject, `%${search}%`),
            ilike(contactLeadsTable.message, `%${search}%`)
          )
        : undefined

      const [results, total] = await Promise.all([
        db.query.contactLeadsTable.findMany({
          where,
          limit,
          offset: (page - 1) * limit,
          orderBy: [
            sortOrder === SortOrderEnum.ASC
              ? asc(contactLeadsTable[sortBy || 'createdAt'])
              : desc(contactLeadsTable[sortBy || 'createdAt'])
          ]
        }),
        db.select({ count: count() }).from(contactLeadsTable).where(where)
      ])

      return [results, total[0]?.count || 0] as const
    }
  )
