'use server'

import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  ne,
  or,
  sql
} from 'drizzle-orm'
import { z } from 'zod'
import { SortOrderEnum } from '~/components/data-table/enum'
import { db } from '~/db'
import { paymentGatewaysTable } from '~/db/schema'
import { getPaginationSchema, getSortSchema } from '~/lib/actions'
import { encryptGatewaySecret } from '~/lib/payment-gateway-crypto'
import { upsertPaymentGatewaySchema } from '~/lib/payment-gateway-validation'
import {
  assertCanManageRestaurant,
  assertMember
} from '~/lib/restaurant-access'
import { authActionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'

export const upsertPaymentGatewayAction = authActionClient
  .inputSchema(upsertPaymentGatewaySchema)
  .action(async ({ parsedInput, ctx: { user } }) => {
    try {
      const {
        id,
        restaurantId,
        name,
        integration,
        configId,
        configSecret,
        configWebhookSecret
      } = parsedInput

      await assertCanManageRestaurant(restaurantId, user.id)

      if (id) {
        const updated = await db.transaction(async tx => {
          const existing = await tx.query.paymentGatewaysTable.findFirst({
            where: and(
              eq(paymentGatewaysTable.id, id),
              eq(paymentGatewaysTable.restaurantId, restaurantId)
            )
          })

          if (!existing) {
            throw new Error('Payment gateway not found or access denied.')
          }

          const nextSecret =
            configSecret && configSecret.trim().length > 0
              ? encryptGatewaySecret(configSecret.trim())
              : existing.config.secret

          const nextWebhookSecret =
            configWebhookSecret && configWebhookSecret.trim().length > 0
              ? encryptGatewaySecret(configWebhookSecret.trim())
              : existing.config.webhookSecret

          const [row] = await tx
            .update(paymentGatewaysTable)
            .set({
              name,
              integration,
              config: {
                id: configId,
                secret: nextSecret,
                webhookSecret: nextWebhookSecret
              }
            })
            .where(
              and(
                eq(paymentGatewaysTable.id, id),
                eq(paymentGatewaysTable.restaurantId, restaurantId)
              )
            )
            .returning()

          if (!row) {
            throw new Error('Payment gateway not found or failed to update.')
          }

          return row
        })

        return updated
      }

      const secret = encryptGatewaySecret((configSecret ?? '').trim())
      const webhookSecret = encryptGatewaySecret(
        (configWebhookSecret ?? '').trim()
      )

      const [inserted] = await db
        .insert(paymentGatewaysTable)
        .values({
          restaurantId,
          name,
          integration,
          config: {
            id: configId,
            secret,
            webhookSecret
          },
          isActive: false
        })
        .returning()

      if (!inserted) {
        throw new Error('Failed to create payment gateway record.')
      }

      return inserted
    } catch (err: any) {
      console.error('Failed to upsert payment gateway:', err)
      throw new Error(
        err.message ||
          'An unexpected error occurred while saving the payment gateway.'
      )
    }
  })

export const deletePaymentGatewayAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      id: stringValidation
    })
  )
  .action(async ({ parsedInput: { restaurantId, id }, ctx: { user } }) => {
    try {
      await assertCanManageRestaurant(restaurantId, user.id)

      const [deleted] = await db
        .delete(paymentGatewaysTable)
        .where(
          and(
            eq(paymentGatewaysTable.id, id),
            eq(paymentGatewaysTable.restaurantId, restaurantId)
          )
        )
        .returning()

      if (!deleted) {
        throw new Error('Payment gateway not found or failed to delete.')
      }

      return deleted
    } catch (err: any) {
      console.error('Failed to delete payment gateway:', err)
      throw new Error(
        err.message ||
          'An unexpected error occurred while deleting the payment gateway.'
      )
    }
  })

export const setPaymentGatewayActiveAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      id: stringValidation
    })
  )
  .action(async ({ parsedInput: { restaurantId, id }, ctx: { user } }) => {
    try {
      await assertCanManageRestaurant(restaurantId, user.id)

      const updated = await db.transaction(async tx => {
        const existing = await tx.query.paymentGatewaysTable.findFirst({
          where: and(
            eq(paymentGatewaysTable.id, id),
            eq(paymentGatewaysTable.restaurantId, restaurantId)
          )
        })

        if (!existing) {
          throw new Error('Payment gateway not found or access denied.')
        }

        await tx
          .update(paymentGatewaysTable)
          .set({ isActive: false })
          .where(
            and(
              eq(paymentGatewaysTable.restaurantId, restaurantId),
              eq(paymentGatewaysTable.integration, existing.integration),
              ne(paymentGatewaysTable.id, existing.id)
            )
          )

        const [row] = await tx
          .update(paymentGatewaysTable)
          .set({ isActive: true })
          .where(
            and(
              eq(paymentGatewaysTable.id, existing.id),
              eq(paymentGatewaysTable.restaurantId, restaurantId)
            )
          )
          .returning()

        if (!row) {
          throw new Error('Payment gateway not found or access denied.')
        }

        return row
      })

      return updated
    } catch (err: any) {
      console.error('Failed to activate payment gateway:', err)
      throw new Error(
        err.message ||
          'An unexpected error occurred while activating the payment gateway.'
      )
    }
  })

export const setPaymentGatewayInactiveAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      id: stringValidation
    })
  )
  .action(async ({ parsedInput: { restaurantId, id }, ctx: { user } }) => {
    try {
      await assertCanManageRestaurant(restaurantId, user.id)

      const [updated] = await db
        .update(paymentGatewaysTable)
        .set({ isActive: false })
        .where(
          and(
            eq(paymentGatewaysTable.id, id),
            eq(paymentGatewaysTable.restaurantId, restaurantId)
          )
        )
        .returning()

      if (!updated) {
        throw new Error('Payment gateway not found or access denied.')
      }

      return updated
    } catch (err: any) {
      console.error('Failed to deactivate payment gateway:', err)
      throw new Error(
        err.message ||
          'An unexpected error occurred while deactivating the payment gateway.'
      )
    }
  })

export const getPaymentGatewaysAction = authActionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      ...getPaginationSchema(),
      ...getSortSchema(['name', 'createdAt', 'integration']),
      search: z.string().trim().optional(),
      filters: z
        .object({
          isActive: z.array(z.boolean()).optional(),
          integration: z.array(z.string()).optional()
        })
        .optional()
    })
  )
  .action(async ({ parsedInput, ctx: { user } }) => {
    const { restaurantId, page, limit, sortBy, sortOrder, search, filters } =
      parsedInput

    await assertMember(restaurantId, user.id)

    const where = and(
      eq(paymentGatewaysTable.restaurantId, restaurantId),
      search
        ? or(
            ilike(paymentGatewaysTable.name, `%${search}%`),
            ilike(paymentGatewaysTable.integration, `%${search}%`)
          )
        : undefined,
      filters?.isActive && filters.isActive.length > 0
        ? inArray(paymentGatewaysTable.isActive, filters.isActive)
        : undefined,
      filters?.integration && filters.integration.length > 0
        ? inArray(paymentGatewaysTable.integration, filters.integration as any)
        : undefined
    )

    const sortColumn = paymentGatewaysTable[sortBy || 'createdAt']

    const [results, total] = await Promise.all([
      db
        .select({
          id: paymentGatewaysTable.id,
          restaurantId: paymentGatewaysTable.restaurantId,
          name: paymentGatewaysTable.name,
          integration: paymentGatewaysTable.integration,
          isActive: paymentGatewaysTable.isActive,
          createdAt: paymentGatewaysTable.createdAt,
          configId: sql<string>`(${paymentGatewaysTable.config} ->> 'id')`.as(
            'config_id'
          )
        })
        .from(paymentGatewaysTable)
        .where(where)
        .limit(limit)
        .offset((page - 1) * limit)
        .orderBy(
          sortOrder === SortOrderEnum.ASC ? asc(sortColumn) : desc(sortColumn),
          asc(paymentGatewaysTable.name)
        ),
      db.select({ count: count() }).from(paymentGatewaysTable).where(where)
    ])

    return [results, total[0]?.count || 0] as const
  })
