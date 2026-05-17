'use server'

import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNull,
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
import { upsertAdminPaymentGatewaySchema } from '~/lib/payment-gateway-validation'
import { superAdminActionClient } from '~/lib/safe-action'

export const getPaymentGateways = superAdminActionClient
  .inputSchema(
    z.object({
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
  .action(
    async ({
      parsedInput: { page, limit, sortBy, sortOrder, search, filters }
    }) => {
      const where = and(
        isNull(paymentGatewaysTable.restaurantId),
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
          ? inArray(
              paymentGatewaysTable.integration,
              filters.integration as any
            )
          : undefined
      )

      const [results, total] = await Promise.all([
        db
          .select({
            id: paymentGatewaysTable.id,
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
            sortOrder === SortOrderEnum.ASC
              ? asc(paymentGatewaysTable[sortBy || 'createdAt'])
              : desc(paymentGatewaysTable[sortBy || 'createdAt'])
          ),
        db.select({ count: count() }).from(paymentGatewaysTable).where(where)
      ])

      return [results, total[0]?.count || 0] as const
    }
  )

export const upsertAdminPaymentGatewayAction = superAdminActionClient
  .inputSchema(upsertAdminPaymentGatewaySchema)
  .action(async ({ parsedInput }) => {
    try {
      const {
        id,
        name,
        integration,
        configId,
        configSecret,
        configWebhookSecret
      } = parsedInput

      if (id) {
        const updated = await db.transaction(async tx => {
          const existing = await tx.query.paymentGatewaysTable.findFirst({
            where: and(
              eq(paymentGatewaysTable.id, id),
              isNull(paymentGatewaysTable.restaurantId)
            )
          })

          if (!existing) {
            throw new Error('Payment gateway not found.')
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
                isNull(paymentGatewaysTable.restaurantId)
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
      console.error('Failed to upsert admin payment gateway:', err)
      throw new Error(
        err.message ||
          'An unexpected error occurred while saving the payment gateway.'
      )
    }
  })

export const deleteAdminPaymentGatewayAction = superAdminActionClient
  .inputSchema(z.string().trim().min(1))
  .action(async ({ parsedInput: id }) => {
    try {
      const [deleted] = await db
        .delete(paymentGatewaysTable)
        .where(
          and(
            eq(paymentGatewaysTable.id, id),
            isNull(paymentGatewaysTable.restaurantId)
          )
        )
        .returning()

      if (!deleted) {
        throw new Error('Payment gateway not found or failed to delete.')
      }

      return deleted
    } catch (err: any) {
      console.error('Failed to delete admin payment gateway:', err)
      throw new Error(
        err.message ||
          'An unexpected error occurred while deleting the payment gateway.'
      )
    }
  })

export const setAdminPaymentGatewayActiveAction = superAdminActionClient
  .inputSchema(z.string().trim().min(1))
  .action(async ({ parsedInput: id }) => {
    try {
      const updated = await db.transaction(async tx => {
        const existing = await tx.query.paymentGatewaysTable.findFirst({
          where: and(
            eq(paymentGatewaysTable.id, id),
            isNull(paymentGatewaysTable.restaurantId)
          )
        })

        if (!existing) {
          throw new Error('Payment gateway not found.')
        }

        await tx
          .update(paymentGatewaysTable)
          .set({ isActive: false })
          .where(
            and(
              isNull(paymentGatewaysTable.restaurantId),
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
              isNull(paymentGatewaysTable.restaurantId)
            )
          )
          .returning()

        if (!row) {
          throw new Error('Payment gateway not found or failed to activate.')
        }

        return row
      })

      return updated
    } catch (err: any) {
      console.error('Failed to activate admin payment gateway:', err)
      throw new Error(
        err.message ||
          'An unexpected error occurred while activating the payment gateway.'
      )
    }
  })

export const setAdminPaymentGatewayInactiveAction = superAdminActionClient
  .inputSchema(z.string().trim().min(1))
  .action(async ({ parsedInput: id }) => {
    try {
      const [updated] = await db
        .update(paymentGatewaysTable)
        .set({ isActive: false })
        .where(
          and(
            eq(paymentGatewaysTable.id, id),
            isNull(paymentGatewaysTable.restaurantId)
          )
        )
        .returning()

      if (!updated) {
        throw new Error('Payment gateway not found or failed to update.')
      }

      return updated
    } catch (err: any) {
      console.error('Failed to deactivate admin payment gateway:', err)
      throw new Error(
        err.message ||
          'An unexpected error occurred while deactivating the payment gateway.'
      )
    }
  })
