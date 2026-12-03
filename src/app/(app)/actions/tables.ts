'use server'

import { and, asc, count, desc, eq, ilike, inArray } from 'drizzle-orm'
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
import { AppError, AppErrorCode } from '~/lib/errors'
import { assertTableQuota } from '~/lib/plan-limits'
import {
  assertCanManageRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { likeContains } from '~/lib/search'
import { generateTableCode } from '~/lib/table-code'
import { optionalStringValidation, stringValidation } from '~/lib/validations'
import { upsertTableSchema } from './tables.validation'

export const upsertTableAction = authActionClient
  .inputSchema(upsertTableSchema)
  .action(
    withWideEvent(
      'upsertTableAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { id, ...data } = parsedInput

        await assertCanManageRestaurant(data.restaurantId, user.id)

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

          const [updated] = await db
            .update(restaurantTablesTable)
            .set(data)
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
        }

        if (data.isActive) {
          await assertTableQuota(data.restaurantId)
        }

        const [inserted] = await db
          .insert(restaurantTablesTable)
          .values(data)
          .returning()

        if (!inserted) {
          throw new AppError(
            AppErrorCode.INTERNAL,
            'Failed to create table record.'
          )
        }

        return inserted
      }
    )
  )

/**
 * Gives a table a new menu link code. The old link and its printed QR code
 * stop working at once, including for guests who already have the menu open.
 */
export const regenerateTableCodeAction = authActionClient
  .inputSchema(
    z.object({ id: stringValidation, restaurantId: stringValidation })
  )
  .action(
    withWideEvent(
      'regenerateTableCodeAction',
      async ({ parsedInput: { id, restaurantId }, ctx: { user } }) => {
        await assertCanManageRestaurant(restaurantId, user.id)

        const [updated] = await db
          .update(restaurantTablesTable)
          .set({ code: generateTableCode() })
          .where(
            and(
              eq(restaurantTablesTable.id, id),
              eq(restaurantTablesTable.restaurantId, restaurantId)
            )
          )
          .returning({
            id: restaurantTablesTable.id,
            code: restaurantTablesTable.code
          })

        if (!updated) {
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'Table not found. Refresh the page and try again.'
          )
        }

        return updated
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
          ? ilike(restaurantTablesTable.name, likeContains(search))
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
