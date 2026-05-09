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
  getOrCreateStripeCustomer
} from '~/lib/saas-billing'
import { authActionClient } from '~/lib/safe-action'
import { StripeClient } from '~/lib/stripe'

type GatewayIntegration = 'Stripe' | 'Razorpay'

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

type LoadedPrice = Awaited<ReturnType<typeof loadPriceOrThrow>>

function stripeIntervalForCycle(cycle: LoadedPrice['cycle']): 'month' | 'year' {
  return cycle === 'annual' ? 'year' : 'month'
}

function razorpayPeriodForCycle(
  cycle: LoadedPrice['cycle']
): 'monthly' | 'yearly' {
  return cycle === 'annual' ? 'yearly' : 'monthly'
}

async function ensureStripePriceId(
  price: LoadedPrice,
  stripe: ReturnType<typeof StripeClient>
): Promise<string> {
  if (price.stripePriceId) return price.stripePriceId

  const created = await stripe.prices.create({
    currency: price.currencyCode.toLowerCase(),
    unit_amount: price.amountInSmallestUnit,
    recurring: { interval: stripeIntervalForCycle(price.cycle) },
    product_data: {
      name: price.plan?.name
        ? `${price.plan.name} (${price.cycle})`
        : `Plan (${price.cycle})`,
      metadata: {
        planId: price.planId,
        priceId: price.id,
        cycle: price.cycle
      }
    },
    metadata: {
      planId: price.planId,
      priceId: price.id,
      cycle: price.cycle
    }
  })

  await db
    .update(planPricesTable)
    .set({ stripePriceId: created.id })
    .where(eq(planPricesTable.id, price.id))

  return created.id
}

async function ensureRazorpayPlanId(
  price: LoadedPrice,
  razorpay: ReturnType<typeof RazorpayClient>
): Promise<string> {
  if (price.razorpayPlanId) return price.razorpayPlanId

  const planName = price.plan?.name
    ? `${price.plan.name} (${price.cycle})`
    : `Plan (${price.cycle})`

  const created = await (razorpay as any).plans.create({
    period: razorpayPeriodForCycle(price.cycle),
    interval: 1,
    item: {
      name: planName,
      amount: price.amountInSmallestUnit,
      currency: price.currencyCode,
      description: price.plan?.description ?? undefined
    }
  })

  if (!created?.id) throw new Error('Razorpay did not return a plan ID.')

  await db
    .update(planPricesTable)
    .set({ razorpayPlanId: created.id })
    .where(eq(planPricesTable.id, price.id))

  return created.id
}

async function pickIntegrationForCheckout(
  price: LoadedPrice
): Promise<GatewayIntegration> {
  if (price.razorpayPlanId) return 'Razorpay'
  if (price.stripePriceId) return 'Stripe'

  const [stripeGateway, razorpayGateway] = await Promise.all([
    getGlobalGateway('Stripe'),
    getGlobalGateway('Razorpay')
  ])

  if (!stripeGateway && !razorpayGateway) {
    throw new Error('No billing gateway is configured.')
  }

  // Practical default: INR → Razorpay (if available), otherwise Stripe.
  if (price.currencyCode === 'INR' && razorpayGateway) return 'Razorpay'
  if (stripeGateway) return 'Stripe'
  return 'Razorpay'
}

export const createCheckoutSessionAction = authActionClient
  .inputSchema(priceIdSchema)
  .action(async ({ parsedInput: { priceId }, ctx: { user } }) => {
    const price = await loadPriceOrThrow(priceId)
    const integration = await pickIntegrationForCheckout(price)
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

      const stripePriceId = await ensureStripePriceId(price, stripe)

      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        customer: stripeCustomerId,
        line_items: [{ price: stripePriceId, quantity: 1 }],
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
      if (!session.url) throw new Error('Stripe did not return a checkout URL.')
      return { url: session.url }
    }

    const { razorpayCustomerId, gateway } = await getOrCreateRazorpayCustomer(
      user.id
    )
    const razorpay = RazorpayClient(gateway.configId, gateway.secret)

    const razorpayPlanId = await ensureRazorpayPlanId(price, razorpay)

    const totalCount = price.cycle === 'annual' ? 5 : 60
    const subscription = await razorpay.subscriptions.create({
      plan_id: razorpayPlanId,
      customer_notify: 1,
      total_count: totalCount,
      customer_id: razorpayCustomerId,
      notes: {
        userId: user.id,
        planId: price.planId,
        priceId: price.id
      }
    } as any)
    const url = subscription.short_url
    if (!url) throw new Error('Razorpay did not return a payment URL.')
    return { url }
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
    const gateway = await getGlobalGateway(integration)
    if (!gateway) throw new Error(`${integration} billing is not configured.`)

    if (integration === 'Stripe') {
      const stripe = StripeClient(gateway.secret)

      const stripePriceId = await ensureStripePriceId(price, stripe)

      const sub = await stripe.subscriptions.retrieve(
        current.gatewaySubscriptionId
      )
      const itemId = sub.items.data[0]?.id
      if (!itemId) throw new Error('Stripe subscription item missing.')
      await stripe.subscriptions.update(current.gatewaySubscriptionId, {
        items: [{ id: itemId, price: stripePriceId }],
        proration_behavior: 'create_prorations',
        metadata: {
          userId: user.id,
          planId: price.planId,
          priceId: price.id
        }
      })
    } else {
      const razorpay = RazorpayClient(gateway.configId, gateway.secret)

      const razorpayPlanId = await ensureRazorpayPlanId(price, razorpay)

      await razorpay.subscriptions.update(current.gatewaySubscriptionId, {
        plan_id: razorpayPlanId,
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
