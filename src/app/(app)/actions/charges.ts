'use server'

import { and, asc, count, desc, eq, ilike, ne, or, sql } from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import {
  restaurantChargesTable,
  restaurantsTable,
  taxClassesTable
} from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { MAX_CHARGES_PER_RESTAURANT } from '~/lib/constants'
import { currencyDigits } from '~/lib/currency'
import { AppError, AppErrorCode, rethrowUniqueViolation } from '~/lib/errors'
import { money, moneyString } from '~/lib/money'
import {
  assertCanManageRestaurant,
  assertCanOperateRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { likeContains } from '~/lib/search'
import {
  assertAtCurrencyScale,
  optionalStringValidation,
  stringValidation
} from '~/lib/validations'
import { upsertChargeSchema } from './charges.validation'

const DUPLICATE_NAME_MESSAGE =
  'A charge with this name already exists. Pick a different name.'

/**
 * Create or update a charge in the registry.
 *
 * Editing a charge changes new orders only. Orders that already carry it keep
 * the snapshot they were priced with.
 */
export const upsertChargeAction = authActionClient
  .inputSchema(upsertChargeSchema)
  .action(
    withWideEvent(
      'upsertChargeAction',
      async ({ parsedInput, ctx: { user } }) => {
        const { id, restaurantId, name, type, apply } = parsedInput

        await assertCanManageRestaurant(restaurantId, user.id)

        const [restaurant, existing] = await Promise.all([
          db.query.restaurantsTable.findFirst({
            where: eq(restaurantsTable.id, restaurantId),
            columns: { currencyCode: true }
          }),
          id
            ? db.query.restaurantChargesTable.findFirst({
                where: and(
                  eq(restaurantChargesTable.id, id),
                  eq(restaurantChargesTable.restaurantId, restaurantId)
                ),
                columns: { id: true, taxClassId: true }
              })
            : undefined
        ])
        if (!restaurant) {
          throw new AppError(AppErrorCode.NOT_FOUND, 'Restaurant not found.')
        }
        if (id && !existing) {
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'This charge no longer exists. Refresh the page and try again.'
          )
        }

        // Percentages keep their decimals as typed. A flat amount must fit the
        // currency, and is stored at its scale.
        let value: string
        if (type === 'flat') {
          assertAtCurrencyScale(
            parsedInput.value,
            restaurant.currencyCode,
            'Charge'
          )
          value = moneyString(
            parsedInput.value,
            currencyDigits(restaurant.currencyCode)
          )
        } else {
          value = money(parsedInput.value).toString()
        }

        const taxClassId = parsedInput.taxClassId || null
        if (taxClassId) {
          const taxClass = await db.query.taxClassesTable.findFirst({
            where: and(
              eq(taxClassesTable.id, taxClassId),
              eq(taxClassesTable.restaurantId, restaurantId)
            ),
            columns: { isActive: true }
          })
          if (!taxClass) {
            throw new AppError(
              AppErrorCode.NOT_FOUND,
              'This tax class no longer exists. Refresh the page and pick another.'
            )
          }
          // An inactive class stays on a charge that already uses it, the
          // same way it stays on a menu item, but cannot be newly picked.
          if (!taxClass.isActive && existing?.taxClassId !== taxClassId) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              'This tax class is inactive. Pick an active tax class.'
            )
          }
        }

        const [duplicate] = await db
          .select({ id: restaurantChargesTable.id })
          .from(restaurantChargesTable)
          .where(
            and(
              eq(restaurantChargesTable.restaurantId, restaurantId),
              sql`lower(${restaurantChargesTable.name}) = lower(${name})`,
              id ? ne(restaurantChargesTable.id, id) : undefined
            )
          )
          .limit(1)
        if (duplicate) {
          throw new AppError(AppErrorCode.CONFLICT, DUPLICATE_NAME_MESSAGE)
        }

        if (!id) {
          const [row] = await db
            .select({ count: count() })
            .from(restaurantChargesTable)
            .where(eq(restaurantChargesTable.restaurantId, restaurantId))
          if ((row?.count ?? 0) >= MAX_CHARGES_PER_RESTAURANT) {
            throw new AppError(
              AppErrorCode.BAD_REQUEST,
              `A restaurant can have up to ${MAX_CHARGES_PER_RESTAURANT} charges. Delete one you no longer use to add another.`
            )
          }
        }

        const data = {
          restaurantId,
          name,
          description: parsedInput.description || null,
          type,
          value,
          apply,
          taxClassId,
          autoApplyQr: parsedInput.autoApplyQr,
          autoApplyStaff: parsedInput.autoApplyStaff,
          isActive: parsedInput.isActive,
          sortOrder: parsedInput.sortOrder
        }

        try {
          const [charge] = id
            ? await db
                .update(restaurantChargesTable)
                .set(data)
                .where(
                  and(
                    eq(restaurantChargesTable.id, id),
                    eq(restaurantChargesTable.restaurantId, restaurantId)
                  )
                )
                .returning()
            : await db.insert(restaurantChargesTable).values(data).returning()

          if (!charge) {
            throw new AppError(
              AppErrorCode.NOT_FOUND,
              'This charge no longer exists. Refresh the page and try again.'
            )
          }
          return charge
        } catch (error) {
          // Two saves with the same name can both pass the check above.
          rethrowUniqueViolation(error, DUPLICATE_NAME_MESSAGE)
        }
      }
    )
  )

/**
 * Remove a charge from the registry.
 *
 * Orders and invoices that carry it keep their own copy and only lose the link
 * back. Set a charge to inactive instead to keep it in the list.
 */
export const deleteChargeAction = authActionClient
  .inputSchema(
    z.object({ id: stringValidation, restaurantId: stringValidation })
  )
  .action(
    withWideEvent(
      'deleteChargeAction',
      async ({ parsedInput: { id, restaurantId }, ctx: { user } }) => {
        await assertCanManageRestaurant(restaurantId, user.id)

        const [deleted] = await db
          .delete(restaurantChargesTable)
          .where(
            and(
              eq(restaurantChargesTable.id, id),
              eq(restaurantChargesTable.restaurantId, restaurantId)
            )
          )
          .returning({ id: restaurantChargesTable.id })

        if (!deleted) {
          throw new AppError(
            AppErrorCode.NOT_FOUND,
            'This charge no longer exists. Refresh the page and try again.'
          )
        }
        return deleted
      }
    )
  )

export const getChargesAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'type', 'isActive', 'sortOrder', 'createdAt']),
      search: optionalStringValidation
    })
  )
  .action(
    withWideEvent(
      'getChargesAction',
      async ({
        parsedInput: { restaurantId, page, limit, sortBy, sortOrder, search },
        ctx: { user }
      }) => {
        await assertMember(restaurantId, user.id)

        const where = and(
          eq(restaurantChargesTable.restaurantId, restaurantId),
          search
            ? or(
                ilike(restaurantChargesTable.name, likeContains(search)),
                ilike(restaurantChargesTable.description, likeContains(search))
              )
            : undefined
        )

        const sortColumn = restaurantChargesTable[sortBy || 'sortOrder']

        const [charges, total] = await Promise.all([
          db.query.restaurantChargesTable.findMany({
            where,
            limit,
            offset: (page - 1) * limit,
            orderBy: [
              sortOrder === SortOrderEnum.DESC
                ? desc(sortColumn)
                : asc(sortColumn),
              asc(restaurantChargesTable.name),
              asc(restaurantChargesTable.id)
            ],
            with: { taxClass: { columns: { id: true, name: true } } }
          }),
          db
            .select({ count: count() })
            .from(restaurantChargesTable)
            .where(where)
        ])

        return [charges, total[0]?.count || 0] as const
      }
    )
  )

/**
 * Active charges staff can put on an order, with the ones a staff order
 * starts with marked.
 */
export const getOrderableChargesAction = authActionClient
  .inputSchema(z.object({ restaurantId: stringValidation }))
  .action(
    withWideEvent(
      'getOrderableChargesAction',
      async ({ parsedInput: { restaurantId }, ctx: { user } }) => {
        await assertCanOperateRestaurant(restaurantId, user.id)

        return db.query.restaurantChargesTable.findMany({
          where: and(
            eq(restaurantChargesTable.restaurantId, restaurantId),
            eq(restaurantChargesTable.isActive, true)
          ),
          columns: {
            id: true,
            name: true,
            type: true,
            value: true,
            apply: true,
            autoApplyStaff: true
          },
          orderBy: [
            asc(restaurantChargesTable.sortOrder),
            asc(restaurantChargesTable.name),
            asc(restaurantChargesTable.id)
          ]
        })
      }
    )
  )
