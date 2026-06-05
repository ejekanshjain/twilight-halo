'use server'

import { eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~/db'
import { planPricesTable, plansTable, subscriptionsTable } from '~/db/schema'
import { RazorpayClient } from '~/lib/razorpay'
import { assertCanManageRestaurant } from '~/lib/restaurant-access'
import {
  getCurrentSubscription,
  getInvoiceHistory,
  getOrCreateRazorpayCustomer,
  getPlatformRazorpay
} from '~/lib/saas-billing'
import { authActionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'

const restaurantIdSchema = z.object({
  restaurantId: stringValidation
})

const priceSchema = z.object({
  restaurantId: stringValidation,
  priceId: stringValidation
})

function razorpayPeriodForCycle(cycle: string): 'monthly' | 'yearly' {
  return cycle === 'annual' ? 'yearly' : 'monthly'
}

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

export const getBillingOverviewAction = authActionClient
  .inputSchema(restaurantIdSchema)
  .action(async ({ parsedInput: { restaurantId }, ctx: { user } }) => {
    await assertCanManageRestaurant(restaurantId, user.id)
    const [subscription, invoices] = await Promise.all([
      getCurrentSubscription(restaurantId),
      getInvoiceHistory(restaurantId)
    ])
    return { subscription: subscription ?? null, invoices }
  })

export const createCheckoutSessionAction = authActionClient
  .inputSchema(priceSchema)
  .action(async ({ parsedInput: { restaurantId, priceId }, ctx: { user } }) => {
    await assertCanManageRestaurant(restaurantId, user.id)

    const price = await loadPriceOrThrow(priceId)
    const current = await getCurrentSubscription(restaurantId)

    if (current && current.status !== 'trialing') {
      throw new Error(
        'This restaurant already has an active subscription. Use change plan instead.'
      )
    }

    const razorpayCustomerId = await getOrCreateRazorpayCustomer(restaurantId)
    const { keyId, keySecret } = getPlatformRazorpay()
    const razorpay = RazorpayClient(keyId, keySecret)

    const razorpayPlanId = await ensureRazorpayPlanId(price, razorpay)

    const totalCount = price.cycle === 'annual' ? 5 : 60
    const subscription = await razorpay.subscriptions.create({
      plan_id: razorpayPlanId,
      customer_notify: 1,
      total_count: totalCount,
      customer_id: razorpayCustomerId,
      notes: {
        restaurantId,
        planId: price.planId,
        priceId: price.id
      }
    } as any)

    const url = subscription.short_url
    if (!url) throw new Error('Razorpay did not return a payment URL.')
    return { url }
  })

export const changePlanAction = authActionClient
  .inputSchema(priceSchema)
  .action(async ({ parsedInput: { restaurantId, priceId }, ctx: { user } }) => {
    await assertCanManageRestaurant(restaurantId, user.id)

    const price = await loadPriceOrThrow(priceId)
    const current = await getCurrentSubscription(restaurantId)
    if (!current || !current.gatewaySubscriptionId) {
      throw new Error('No active paid subscription to change.')
    }
    if (current.priceId === price.id) {
      throw new Error('You are already on this plan.')
    }

    const { keyId, keySecret } = getPlatformRazorpay()
    const razorpay = RazorpayClient(keyId, keySecret)

    const razorpayPlanId = await ensureRazorpayPlanId(price, razorpay)

    await razorpay.subscriptions.update(current.gatewaySubscriptionId, {
      plan_id: razorpayPlanId,
      schedule_change_at: 'now'
    } as never)

    return { ok: true }
  })

export const cancelSubscriptionAction = authActionClient
  .inputSchema(restaurantIdSchema)
  .action(async ({ parsedInput: { restaurantId }, ctx: { user } }) => {
    await assertCanManageRestaurant(restaurantId, user.id)

    const current = await getCurrentSubscription(restaurantId)
    if (!current || !current.gatewaySubscriptionId) {
      throw new Error('No active paid subscription to cancel.')
    }

    const { keyId, keySecret } = getPlatformRazorpay()
    const razorpay = RazorpayClient(keyId, keySecret)
    await razorpay.subscriptions.cancel(current.gatewaySubscriptionId, true)

    await db
      .update(subscriptionsTable)
      .set({ cancelAtPeriodEnd: true, canceledAt: new Date() })
      .where(eq(subscriptionsTable.id, current.id))

    return { ok: true }
  })

export const getAvailablePlansAction = authActionClient.action(async () => {
  const plans = await db.query.plansTable.findMany({
    where: eq(plansTable.isActive, true),
    with: { prices: true },
    orderBy: (table, { asc }) => [asc(table.sortOrder)]
  })
  return plans.filter(p => !p.trial && !p.hidden)
})
