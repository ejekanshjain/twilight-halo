'use server'

import { and, asc, count, desc, eq, ilike, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import {
  invoiceChargesTable,
  invoiceItemsTable,
  menuItemsTable,
  restaurantChargesTable,
  salesOrderChargesTable,
  salesOrderItemsTable,
  taxClassesTable,
  taxRatesTable
} from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { AppError, AppErrorCode, isForeignKeyViolation } from '~/lib/errors'
import { money } from '~/lib/money'
import {
  assertCanManageRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { likeContains } from '~/lib/search'
import { optionalStringValidation, stringValidation } from '~/lib/validations'
import { upsertTaxClassSchema } from './tax-classes.validation'

/** Every table whose rows name a tax class, and so block deleting it. */
type TaxClassReference =
  | typeof menuItemsTable
  | typeof restaurantChargesTable
  | typeof salesOrderItemsTable
  | typeof invoiceItemsTable
  | typeof salesOrderChargesTable
  | typeof invoiceChargesTable

export const upsertTaxClassAction = authActionClient
  .inputSchema(upsertTaxClassSchema)
  .action(
    withWideEvent(
      'upsertTaxClassAction',
      async ({ parsedInput, ctx: { user } }) => {
        const {
          id,
          restaurantId,
          name,
          description,
          isDefault,
          includedInPrice,
          isActive,
          rates
        } = parsedInput

        await assertCanManageRestaurant(restaurantId, user.id)

        if (isDefault && !isActive) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'An inactive tax class cannot be the default. Pick another default first.'
          )
        }

        return await db.transaction(async tx => {
          if (isDefault) {
            await tx
              .update(taxClassesTable)
              .set({ isDefault: false })
              .where(eq(taxClassesTable.restaurantId, restaurantId))
          }

          const taxClassData = {
            restaurantId,
            name,
            description: description || null,
            isDefault,
            includedInPrice,
            isActive
          }

          const taxClass = id
            ? await tx
                .update(taxClassesTable)
                .set(taxClassData)
                .where(
                  and(
                    eq(taxClassesTable.id, id),
                    eq(taxClassesTable.restaurantId, restaurantId)
                  )
                )
                .returning()
                .then(rows => rows[0])
            : await tx
                .insert(taxClassesTable)
                .values(taxClassData)
                .returning()
                .then(rows => rows[0])

          if (!taxClass) {
            throw new AppError(
              AppErrorCode.INTERNAL,
              'Failed to save tax class.'
            )
          }

          await tx
            .delete(taxRatesTable)
            .where(eq(taxRatesTable.taxClassId, taxClass.id))

          await tx.insert(taxRatesTable).values(
            rates.map((r, index) => ({
              taxClassId: taxClass.id,
              name: r.name,
              rate: money(r.rate).toFixed(4),
              priority: index
            }))
          )

          return taxClass
        })
      }
    )
  )

export const deleteTaxClassAction = authActionClient
  .inputSchema(
    z.object({ id: stringValidation, restaurantId: stringValidation })
  )
  .action(
    withWideEvent(
      'deleteTaxClassAction',
      async ({ parsedInput: { id, restaurantId }, ctx: { user } }) => {
        await assertCanManageRestaurant(restaurantId, user.id)

        const taxClass = await db.query.taxClassesTable.findFirst({
          where: and(
            eq(taxClassesTable.id, id),
            eq(taxClassesTable.restaurantId, restaurantId)
          ),
          columns: { id: true }
        })
        if (!taxClass) {
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'Tax class not found or failed to delete.'
          )
        }

        const countWhere = (table: TaxClassReference) =>
          db
            .select({ count: count() })
            .from(table)
            .where(eq(table.taxClassId, id))
            .then(rows => rows[0]?.count ?? 0)

        const [
          menuItems,
          charges,
          orderItems,
          invoiceItems,
          orderCharges,
          invoiceCharges
        ] = await Promise.all([
          countWhere(menuItemsTable),
          countWhere(restaurantChargesTable),
          countWhere(salesOrderItemsTable),
          countWhere(invoiceItemsTable),
          countWhere(salesOrderChargesTable),
          countWhere(invoiceChargesTable)
        ])

        if (menuItems) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            `${menuItems} menu ${menuItems === 1 ? 'item uses' : 'items use'} this tax class. Move them to another class, or set this one to inactive to stop offering it.`
          )
        }

        if (charges) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            `${charges} ${charges === 1 ? 'charge uses' : 'charges use'} this tax class. Move them to another class, or set this one to inactive.`
          )
        }

        if (orderItems + invoiceItems + orderCharges + invoiceCharges > 0) {
          throw new AppError(
            AppErrorCode.BAD_REQUEST,
            'Orders or invoices were taxed with this class, so it cannot be deleted. Set it to inactive instead.'
          )
        }

        return await db
          .transaction(async tx => {
            const [deleted] = await tx
              .delete(taxClassesTable)
              .where(
                and(
                  eq(taxClassesTable.id, id),
                  eq(taxClassesTable.restaurantId, restaurantId)
                )
              )
              .returning()

            if (!deleted) {
              throw new AppError(
                AppErrorCode.NOT_FOUND,
                'Tax class not found or failed to delete.'
              )
            }

            return deleted
          })
          .catch(error => {
            // Something began using the class after the counts above ran.
            if (isForeignKeyViolation(error)) {
              throw new AppError(
                AppErrorCode.BAD_REQUEST,
                'Something started using this tax class while you were deleting it. Set it to inactive instead.'
              )
            }
            throw error
          })
      }
    )
  )

export const getTaxClassesAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'isDefault', 'includedInPrice', 'createdAt']),
      search: optionalStringValidation
    })
  )
  .action(
    withWideEvent(
      'getTaxClassesAction',
      async ({
        parsedInput: { restaurantId, page, limit, sortBy, sortOrder, search },
        ctx: { user }
      }) => {
        await assertMember(restaurantId, user.id)

        const where = and(
          eq(taxClassesTable.restaurantId, restaurantId),
          search
            ? or(
                ilike(taxClassesTable.name, likeContains(search)),
                ilike(taxClassesTable.description, likeContains(search))
              )
            : undefined
        )

        const sortColumn = taxClassesTable[sortBy || 'name']

        const [results, total] = await Promise.all([
          db.query.taxClassesTable.findMany({
            where,
            limit,
            offset: (page - 1) * limit,
            orderBy: [
              sortOrder === SortOrderEnum.ASC
                ? asc(sortColumn)
                : desc(sortColumn),
              asc(taxClassesTable.name)
            ],
            with: {
              rates: {
                orderBy: [asc(taxRatesTable.priority), asc(taxRatesTable.name)]
              }
            }
          }),
          db.select({ count: count() }).from(taxClassesTable).where(where)
        ])

        return [results, total[0]?.count || 0] as const
      }
    )
  )

export const getTaxClassOptionsAction = authActionClient
  .inputSchema(z.string())
  .action(
    withWideEvent(
      'getTaxClassOptionsAction',
      async ({ parsedInput: restaurantId, ctx: { user } }) => {
        await assertMember(restaurantId, user.id)

        const options = await db
          .select({
            id: taxClassesTable.id,
            name: taxClassesTable.name,
            isDefault: taxClassesTable.isDefault,
            isActive: taxClassesTable.isActive,
            includedInPrice: taxClassesTable.includedInPrice
          })
          .from(taxClassesTable)
          .where(eq(taxClassesTable.restaurantId, restaurantId))
          .orderBy(
            desc(taxClassesTable.isActive),
            desc(taxClassesTable.isDefault),
            asc(taxClassesTable.name)
          )

        return options
      }
    )
  )
