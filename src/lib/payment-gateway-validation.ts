import { z } from 'zod'
import { stringValidation } from '~/lib/validations'

export const PAYMENT_GATEWAY_INTEGRATIONS = ['Razorpay', 'Stripe'] as const
export type PaymentGatewayIntegration =
  (typeof PAYMENT_GATEWAY_INTEGRATIONS)[number]

function refineSecrets(
  val: { id?: string; configSecret?: string; configWebhookSecret?: string },
  ctx: z.RefinementCtx
) {
  if (!val.id) {
    if (!val.configSecret || val.configSecret.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Secret is required when creating a new gateway.',
        path: ['configSecret']
      })
    }
    if (
      !val.configWebhookSecret ||
      val.configWebhookSecret.trim().length === 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Webhook secret is required when creating a new gateway.',
        path: ['configWebhookSecret']
      })
    }
  }
}

const paymentGatewayBaseSchema = z.object({
  id: z.string().trim().optional(),
  name: stringValidation,
  integration: z.enum(PAYMENT_GATEWAY_INTEGRATIONS),
  configId: stringValidation,
  configSecret: z.string().trim().optional().or(z.literal('')),
  configWebhookSecret: z.string().trim().optional().or(z.literal(''))
})

export const upsertAdminPaymentGatewaySchema =
  paymentGatewayBaseSchema.superRefine(refineSecrets)

export type UpsertAdminPaymentGatewayForm = z.infer<
  typeof upsertAdminPaymentGatewaySchema
>

export const upsertPaymentGatewaySchema = paymentGatewayBaseSchema
  .extend({ restaurantId: stringValidation })
  .superRefine(refineSecrets)

export type UpsertPaymentGatewayForm = z.infer<
  typeof upsertPaymentGatewaySchema
>
