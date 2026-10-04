'use server'

import { and, asc, count, desc, eq, ilike, inArray, ne, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import {
  invoicesTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  salesOrdersTable
} from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { MAX_FILTER_VALUES } from '~/lib/constants'
import { AppError, AppErrorCode, rethrowUniqueViolation } from '~/lib/errors'
import { assertTableQuota } from '~/lib/plan-limits'
import {
  assertCanManageRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { likeContains } from '~/lib/search'
import {
  optionalStringValidation,
  slugifyName,
  slugValidation,
  stringValidation
} from '~/lib/validations'
import { upsertTableSchema } from './tables.validation'

export const upsertTableAction = authActionClient
  .inputSchema(upsertTableSchema)
  .action(
    withWideEvent(
      'upsertTableAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { id, ...data } = parsedInput

        await assertCanManageRestaurant(data.restaurantId, user.id)

        const rawSlug = data.slug?.trim() || slugifyName(data.name)
        const parsedSlug = slugValidation.safeParse(rawSlug)
        if (!parsedSlug.success) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            rawSlug
              ? 'Slug can only contain lowercase letters, numbers, and hyphens.'
              : 'Could not build a URL slug from that table name. Enter a slug with lowercase letters, numbers, or hyphens.'
          )
        }
        const slug = parsedSlug.data

        const slugTaken = await db.query.restaurantTablesTable.findFirst({
          where: and(
            eq(restaurantTablesTable.restaurantId, data.restaurantId),
            eq(restaurantTablesTable.slug, slug),
            id ? ne(restaurantTablesTable.id, id) : undefined
          ),
          columns: { id: true }
        })
        if (slugTaken) {
          throw new AppError(
            AppErrorCode.CONFLICT,
            'A table with this slug already exists. Choose a different slug.'
          )
        }

        if (id) {
          const existing = await db.query.restaurantTablesTable.findFirst({
            where: and(
              eq(restaurantTablesTable.id, id),
              eq(restaurantTablesTable.restaurantId, data.restaurantId)
            ),
            columns: { id: true, isActive: true }
          })
          if (!existing) {
            throw new AppError(
              AppErrorCode.NOT_FOUND,
              'Table not found or failed to update.'
            )
          }

          if (data.isActive && !existing.isActive) {
            await assertTableQuota(data.restaurantId)
          }

          try {
            const [updated] = await db
              .update(restaurantTablesTable)
              .set({
                ...data,
                slug
              })
              .where(
                and(
                  eq(restaurantTablesTable.id, id),
                  eq(restaurantTablesTable.restaurantId, data.restaurantId)
                )
              )
              .returning()

            if (!updated) {
              throw new AppError(
                AppErrorCode.NOT_FOUND,
                'Table not found or failed to update.'
              )
            }

            return updated
          } catch (error) {
            rethrowUniqueViolation(
              error,
              'A table with this slug already exists. Choose a different slug.'
            )
          }
        }

        if (data.isActive) {
          await assertTableQuota(data.restaurantId)
        }

        try {
          const [inserted] = await db
            .insert(restaurantTablesTable)
            .values({
              ...data,
              slug
            })
            .returning()

          if (!inserted) {
            throw new AppError(
              AppErrorCode.INTERNAL,
              'Failed to create table record.'
            )
          }

          return inserted
        } catch (error) {
          rethrowUniqueViolation(
            error,
            'A table with this slug already exists. Choose a different slug.'
          )
        }
      }
    )
  )

export const deleteTableAction = authActionClient
  .inputSchema(
    z.object({ id: stringValidation, restaurantId: stringValidation })
  )
  .action(
    withWideEvent(
      'deleteTableAction',
      async ({ parsedInput: { id, restaurantId }, ctx: { user } }) => {
        await assertCanManageRestaurant(restaurantId, user.id)

        const table = await db.query.restaurantTablesTable.findFirst({
          where: and(
            eq(restaurantTablesTable.id, id),
            eq(restaurantTablesTable.restaurantId, restaurantId)
          ),
          columns: { id: true }
        })
        if (!table) {
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'Table not found or failed to delete.'
          )
        }

        const [sessions, orders, invoices] = await Promise.all([
          db
            .select({ count: count() })
            .from(restaurantTableSessionsTable)
            .where(eq(restaurantTableSessionsTable.tableId, id)),
          db
            .select({ count: count() })
            .from(salesOrdersTable)
            .where(eq(salesOrdersTable.tableId, id)),
          db
            .select({ count: count() })
            .from(invoicesTable)
            .where(eq(invoicesTable.tableId, id))
        ])

        const linked =
          (sessions[0]?.count ?? 0) +
          (orders[0]?.count ?? 0) +
          (invoices[0]?.count ?? 0)

        if (linked > 0) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'This table has service history and cannot be deleted. Set it to inactive instead to take it out of use.'
          )
        }

        const [deleted] = await db
          .delete(restaurantTablesTable)
          .where(
            and(
              eq(restaurantTablesTable.id, id),
              eq(restaurantTablesTable.restaurantId, restaurantId)
            )
          )
          .returning()

        if (!deleted) {
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'Table not found or failed to delete.'
          )
        }

        return deleted
      }
    )
  )

export const getTablesAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'capacity', 'createdAt']),
      search: optionalStringValidation,
      filters: z
        .object({
          isActive: z.array(z.boolean()).max(MAX_FILTER_VALUES).optional()
        })
        .optional()
    })
  )
  .action(
    withWideEvent('getTablesAction', async ({ parsedInput, ctx: { user } }) => {
      const { restaurantId, page, limit, sortBy, sortOrder, search, filters } =
        parsedInput

      await assertMember(restaurantId, user.id)

      const where = and(
        eq(restaurantTablesTable.restaurantId, restaurantId),
        search
          ? or(
              ilike(restaurantTablesTable.name, likeContains(search)),
              ilike(restaurantTablesTable.slug, likeContains(search))
            )
          : undefined,
        filters?.isActive && filters.isActive.length > 0
          ? inArray(restaurantTablesTable.isActive, filters.isActive)
          : undefined
      )

      const sortColumn = restaurantTablesTable[sortBy || 'name']

      const [tables, total] = await Promise.all([
        db.query.restaurantTablesTable.findMany({
          where,
          limit,
          offset: (page - 1) * limit,
          orderBy: [
            sortOrder === SortOrderEnum.ASC
              ? asc(sortColumn)
              : desc(sortColumn),
            asc(restaurantTablesTable.name)
          ]
        }),
        db.select({ count: count() }).from(restaurantTablesTable).where(where)
      ])

      return [tables, total[0]?.count || 0] as const
    })
  )
