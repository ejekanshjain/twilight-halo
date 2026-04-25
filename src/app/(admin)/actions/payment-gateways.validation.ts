import { z } from 'zod'
import { stringValidation } from '~/lib/validations'

/**
 * Schema for creating or updating a global (admin-managed) payment gateway.
 *
 * - Applies to records where `restaurantId` is NULL.
 * - `configSecret` is required on create.
 * - On update, leaving `configSecret` empty keeps the existing secret.
 */
export const upsertAdminPaymentGatewaySchema = z
  .object({
    id: z.string().trim().optional(),
    name: stringValidation,
    integration: z.enum(['Test', 'Razorpay', 'Stripe']),
    configId: stringValidation,
    configSecret: z.string().trim().optional().or(z.literal(''))
  })
  .superRefine((val, ctx) => {
    if (
      !val.id &&
      (!val.configSecret || val.configSecret.trim().length === 0)
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Secret is required when creating a new gateway.',
        path: ['configSecret']
      })
    }
  })

export type UpsertAdminPaymentGatewayForm = z.infer<
  typeof upsertAdminPaymentGatewaySchema
>
