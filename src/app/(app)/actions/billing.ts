'use server'

import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~/db'
import { planPricesTable, plansTable, subscriptionsTable } from '~/db/schema'
import { env } from '~/env'
import { RazorpayClient } from '~/lib/razorpay'
import {
  getCurrentSubscription,
  getGlobalGateway,
  getInvoiceHistory,
  getOrCreateRazorpayCustomer,
  getOrCreateStripeCustomer,
  pickGatewayForPrice
} from '~/lib/saas-billing'
import { authActionClient } from '~/lib/safe-action'
import { StripeClient } from '~/lib/stripe'

const priceIdSchema = z.object({ priceId: z.string().trim().min(1) })

export const getBillingOverviewAction = authActionClient.action(
  async ({ ctx: { user } }) => {
    const [subscription, invoices] = await Promise.all([
      getCurrentSubscription(user.id),
      getInvoiceHistory(user.id)
    ])
    return { subscription: subscription ?? null, invoices }
  }
)

async function loadPriceOrThrow(priceId: string) {
  const price = await db.query.planPricesTable.findFirst({
    where: eq(planPricesTable.id, priceId),
    with: { plan: true }
  })
  if (!price || !price.plan?.isActive) {
    throw new Error('Selected plan is not available.')
  }
  if (price.plan.trial) {
    throw new Error('You cannot subscribe to the trial plan directly.')
  }
  return price
}

export const createCheckoutSessionAction = authActionClient
  .inputSchema(priceIdSchema)
  .action(async ({ parsedInput: { priceId }, ctx: { user } }) => {
    try {
      const price = await loadPriceOrThrow(priceId)
      const integration = pickGatewayForPrice(price)
      const current = await getCurrentSubscription(user.id)

      if (current && current.status !== 'trialing') {
        throw new Error(
          'You already have an active subscription. Use change plan instead.'
        )
      }

      const baseUrl = env.BETTER_AUTH_URL
      const successUrl = `${baseUrl}/app/billing?status=success`
      const cancelUrl = `${baseUrl}/app/billing?status=cancelled`

      if (integration === 'Stripe') {
        const { stripeCustomerId, gateway } = await getOrCreateStripeCustomer(
          user.id
        )
        const stripe = StripeClient(gateway.secret)
        const session = await stripe.checkout.sessions.create({
          mode: 'subscription',
          customer: stripeCustomerId,
          line_items: [{ price: price.stripePriceId!, quantity: 1 }],
          success_url: successUrl,
          cancel_url: cancelUrl,
          metadata: {
            userId: user.id,
            planId: price.planId,
            priceId: price.id
          },
          subscription_data: {
            metadata: {
              userId: user.id,
              planId: price.planId,
              priceId: price.id
            }
          }
        })
        if (!session.url)
          throw new Error('Stripe did not return a checkout URL.')
        return { url: session.url }
      }

      const { razorpayCustomerId, gateway } = await getOrCreateRazorpayCustomer(
        user.id
      )
      if (!price.razorpayPlanId) {
        throw new Error(`Razorpay plan ID is not set for price ${price.id}. Configure it in the admin panel.`)
      }
      const razorpay = RazorpayClient(gateway.configId, gateway.secret)
      const totalCount = price.cycle === 'annual' ? 5 : 60
      const subscription = await razorpay.subscriptions.create({
        plan_id: price.razorpayPlanId,
        customer_notify: 1,
        total_count: totalCount,
        customer_id: razorpayCustomerId,
        notes: {
          userId: user.id,
          planId: price.planId,
          priceId: price.id
        }
      } as any)
      console.log('razorpay here 2', subscription)
      const url = subscription.short_url
      if (!url) throw new Error('Razorpay did not return a payment URL.')
      return { url }
    } catch (err) {
      console.error(err)
    }
  })

export const changePlanAction = authActionClient
  .inputSchema(priceIdSchema)
  .action(async ({ parsedInput: { priceId }, ctx: { user } }) => {
    const price = await loadPriceOrThrow(priceId)
    const current = await getCurrentSubscription(user.id)
    if (!current || !current.gatewaySubscriptionId || !current.paymentGateway) {
      throw new Error('No active paid subscription to change.')
    }
    if (current.priceId === price.id) {
      throw new Error('You are already on this plan.')
    }
    const integration = current.paymentGateway.integration
    const desiredIntegration = pickGatewayForPrice(price)
    if (integration !== desiredIntegration) {
      throw new Error(
        `Switching between ${integration} and ${desiredIntegration} is not supported. Please cancel and re-subscribe.`
      )
    }
    const gateway = await getGlobalGateway(integration)
    if (!gateway) throw new Error(`${integration} billing is not configured.`)

    if (integration === 'Stripe') {
      const stripe = StripeClient(gateway.secret)
      const sub = await stripe.subscriptions.retrieve(
        current.gatewaySubscriptionId
      )
      const itemId = sub.items.data[0]?.id
      if (!itemId) throw new Error('Stripe subscription item missing.')
      await stripe.subscriptions.update(current.gatewaySubscriptionId, {
        items: [{ id: itemId, price: price.stripePriceId! }],
        proration_behavior: 'create_prorations',
        metadata: {
          userId: user.id,
          planId: price.planId,
          priceId: price.id
        }
      })
    } else {
      const razorpay = RazorpayClient(gateway.configId, gateway.secret)
      await razorpay.subscriptions.update(current.gatewaySubscriptionId, {
        plan_id: price.razorpayPlanId!,
        schedule_change_at: 'now'
      } as never)
    }

    return { ok: true }
  })

export const cancelSubscriptionAction = authActionClient.action(
  async ({ ctx: { user } }) => {
    const current = await getCurrentSubscription(user.id)
    if (!current || !current.gatewaySubscriptionId || !current.paymentGateway) {
      throw new Error('No active paid subscription to cancel.')
    }
    const integration = current.paymentGateway.integration
    const gateway = await getGlobalGateway(integration)
    if (!gateway) throw new Error(`${integration} billing is not configured.`)

    if (integration === 'Stripe') {
      const stripe = StripeClient(gateway.secret)
      await stripe.subscriptions.update(current.gatewaySubscriptionId, {
        cancel_at_period_end: true
      })
    } else {
      const razorpay = RazorpayClient(gateway.configId, gateway.secret)
      await razorpay.subscriptions.cancel(current.gatewaySubscriptionId, true)
    }

    await db
      .update(subscriptionsTable)
      .set({ cancelAtPeriodEnd: true, canceledAt: new Date() })
      .where(eq(subscriptionsTable.id, current.id))

    return { ok: true }
  }
)

export const resumeSubscriptionAction = authActionClient.action(
  async ({ ctx: { user } }) => {
    const current = await getCurrentSubscription(user.id)
    if (!current || !current.gatewaySubscriptionId || !current.paymentGateway) {
      throw new Error('No subscription to resume.')
    }
    if (!current.cancelAtPeriodEnd) {
      throw new Error('Subscription is not scheduled for cancellation.')
    }
    const integration = current.paymentGateway.integration
    if (integration !== 'Stripe') {
      throw new Error(
        'Resume is only supported for Stripe subscriptions. Please re-subscribe to continue with Razorpay.'
      )
    }
    const gateway = await getGlobalGateway(integration)
    if (!gateway) throw new Error('Stripe billing is not configured.')
    const stripe = StripeClient(gateway.secret)
    await stripe.subscriptions.update(current.gatewaySubscriptionId, {
      cancel_at_period_end: false
    })

    await db
      .update(subscriptionsTable)
      .set({ cancelAtPeriodEnd: false, canceledAt: null })
      .where(eq(subscriptionsTable.id, current.id))

    return { ok: true }
  }
)

export const getAvailablePlansAction = authActionClient.action(async () => {
  const plans = await db.query.plansTable.findMany({
    where: eq(plansTable.isActive, true),
    with: { prices: true },
    orderBy: (table, { asc }) => [asc(table.sortOrder)]
  })
  return plans.filter(p => !p.trial && !p.hidden)
})
