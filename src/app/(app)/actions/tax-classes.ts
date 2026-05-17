'use server'

import { and, asc, count, desc, eq, ilike, or } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { taxClassesTable, taxRatesTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import {
  assertCanManageRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'
import { upsertTaxClassSchema } from './tax-classes.validation'

export const upsertTaxClassAction = authActionClient
  .inputSchema(upsertTaxClassSchema)
  .action(async ({ parsedInput, ctx: { user } }) => {
    const {
      id,
      restaurantId,
      name,
      description,
      isDefault,
      includedInPrice,
      rates
    } = parsedInput

    await assertCanManageRestaurant(restaurantId, user.id)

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
        includedInPrice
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
        throw new Error('Failed to save tax class')
      }

      await tx
        .delete(taxRatesTable)
        .where(eq(taxRatesTable.taxClassId, taxClass.id))

      await tx.insert(taxRatesTable).values(
        rates.map((r, index) => ({
          taxClassId: taxClass.id,
          name: r.name,
          rate: r.rate.toString(),
          priority: index
        }))
      )

      return taxClass
    })
  })

export const deleteTaxClassAction = authActionClient
  .inputSchema(
    z.object({ id: stringValidation, restaurantId: stringValidation })
  )
  .action(async ({ parsedInput: { id, restaurantId }, ctx: { user } }) => {
    await assertCanManageRestaurant(restaurantId, user.id)

    return await db.transaction(async tx => {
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
        throw new Error('Tax class not found or failed to delete.')
      }

      await tx.delete(taxRatesTable).where(eq(taxRatesTable.taxClassId, id))

      return deleted
    })
  })

export const getTaxClassesAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'isDefault', 'includedInPrice', 'createdAt']),
      search: z.string().trim().optional()
    })
  )
  .action(
    async ({
      parsedInput: { restaurantId, page, limit, sortBy, sortOrder, search },
      ctx: { user }
    }) => {
      await assertMember(restaurantId, user.id)

      const where = and(
        eq(taxClassesTable.restaurantId, restaurantId),
        search
          ? or(
              ilike(taxClassesTable.name, `%${search}%`),
              ilike(taxClassesTable.description, `%${search}%`)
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

export const getTaxClassOptionsAction = authActionClient
  .inputSchema(z.string())
  .action(async ({ parsedInput: restaurantId, ctx: { user } }) => {
    await assertMember(restaurantId, user.id)

    const options = await db
      .select({
        id: taxClassesTable.id,
        name: taxClassesTable.name,
        isDefault: taxClassesTable.isDefault
      })
      .from(taxClassesTable)
      .where(eq(taxClassesTable.restaurantId, restaurantId))
      .orderBy(desc(taxClassesTable.isDefault), asc(taxClassesTable.name))

    return options
  })
