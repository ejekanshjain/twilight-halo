'use server'

import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  or
} from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { usersTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { adminActionClient } from '~/lib/safe-action'
import {
  createUserSchema,
  updateUserSchema
} from '../admin/settings/users/validation'

/**
 * Retrieves paginated users for admin management.
 * Supports search, sorting, filtering, and pagination.
 *
 * @param page - Page number (1-based)
 * @param limit - Users per page (10-100)
 * @param sortBy - Column to sort by
 * @param sortOrder - Sort direction (asc/desc)
 * @param search - Optional search term for user name or email
 * @param filters - Optional filters for role and banned status
 * @returns A tuple of [users array, total count]
 */
export const getUsers = adminActionClient
  .inputSchema(
    z.object({
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'email', 'createdAt']),
      search: z.string().trim().optional(),
      filters: z
        .object({
          role: z.array(z.string()).optional(),
          banned: z.array(z.boolean()).optional()
        })
        .optional()
    })
  )
  .action(
    async ({
      parsedInput: { page, limit, sortBy, sortOrder, search, filters }
    }) => {
      // Build dynamic WHERE clause from search text and active filters
      const where = and(
        search
          ? or(
              ilike(usersTable.name, `%${search}%`),
              ilike(usersTable.email, `%${search}%`),
              ilike(usersTable.phone, `%${search}%`)
            )
          : undefined,
        filters?.role && filters.role.length > 0
          ? inArray(usersTable.role, filters.role)
          : undefined,
        filters?.banned && filters.banned.length > 0
          ? inArray(usersTable.banned, filters.banned)
          : undefined
      )

      // Execute data query and count query in parallel for performance
      const [results, total] = await Promise.all([
        db.query.usersTable.findMany({
          where,
          limit,
          offset: (page - 1) * limit,
          orderBy: [
            sortOrder === SortOrderEnum.ASC
              ? asc(usersTable[sortBy || 'createdAt'])
              : desc(usersTable[sortBy || 'createdAt'])
          ]
        }),
        db.select({ count: count() }).from(usersTable).where(where)
      ])

      return [results, total[0]?.count || 0] as const
    }
  )

/**
 * Returns distinct user roles for the async role filter.
 * Supports optional search to narrow down results.
 *
 * @param search - Optional search term to filter roles
 * @param limit - Max number of results (default 20)
 * @returns Array of { value, label } for each distinct role
 */
export const getDistinctRoles = adminActionClient
  .inputSchema(
    z.object({
      search: z.string().trim().optional(),
      ...getPaginationSchema(20)
    })
  )
  .action(async ({ parsedInput: { search, limit } }) => {
    const where = and(
      isNotNull(usersTable.role),
      search ? ilike(usersTable.role, `%${search}%`) : undefined
    )

    const rows = await db
      .selectDistinct({ role: usersTable.role })
      .from(usersTable)
      .where(where)
      .orderBy(asc(usersTable.role))
      .limit(limit)

    return rows
      .filter(r => r.role !== null)
      .map(r => ({
        value: r.role!,
        label: r.role!.charAt(0).toUpperCase() + r.role!.slice(1)
      }))
  })

/**
 * Creates a new user.
 * Uses only the local database, without Better Auth's admin API.
 */
export const createUser = adminActionClient
  .inputSchema(createUserSchema)
  .action(async ({ parsedInput }) => {
    const [created] = await db
      .insert(usersTable)
      .values({
        name: parsedInput.name,
        email: parsedInput.email,
        role: parsedInput.role,
        phone: parsedInput.phone ?? null
      })
      .returning()

    return created
  })

/**
 * Updates an existing user by id.
 * Does not use Better Auth admin API; works directly against the users table.
 */
export const updateUser = adminActionClient
  .inputSchema(updateUserSchema)
  .action(async ({ parsedInput }) => {
    const [updated] = await db
      .update(usersTable)
      .set({
        name: parsedInput.name,
        email: parsedInput.email,
        role: parsedInput.role,
        phone: parsedInput.phone ?? null
      })
      .where(eq(usersTable.id, parsedInput.id))
      .returning()

    if (!updated) {
      throw new Error('User not found')
    }

    return updated
  })
