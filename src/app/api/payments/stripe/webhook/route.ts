import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import type Stripe from 'stripe'
import { db } from '~/db'
import {
  planPricesTable,
  subscriptionInvoicesTable,
  subscriptionsTable,
  usersTable
} from '~/db/schema'
import { getGlobalGateway } from '~/lib/saas-billing'
import { StripeClient } from '~/lib/stripe'

const STRIPE_TO_LOCAL_STATUS: Record<
  string,
  'trialing' | 'active' | 'past_due' | 'canceled' | 'incomplete' | 'unpaid'
> = {
  trialing: 'trialing',
  active: 'active',
  past_due: 'past_due',
  canceled: 'canceled',
  incomplete: 'incomplete',
  incomplete_expired: 'canceled',
  unpaid: 'unpaid'
}

function toDate(unixSeconds: number | null | undefined): Date | null {
  if (!unixSeconds) return null
  return new Date(unixSeconds * 1000)
}

async function upsertFromStripeSubscription(
  sub: Stripe.Subscription,
  paymentGatewayId: string
) {
  const userId =
    (sub.metadata?.userId as string | undefined) ??
    (await resolveUserIdFromStripeCustomer(sub.customer))
  if (!userId) {
    console.warn('[stripe-webhook] no user for subscription', sub.id)
    return
  }
  const planId = sub.metadata?.planId as string | undefined
  const priceIdMeta = sub.metadata?.priceId as string | undefined
  const stripePriceId = sub.items.data[0]?.price?.id
  const localPrice = stripePriceId
    ? await db.query.planPricesTable.findFirst({
        where: eq(planPricesTable.stripePriceId, stripePriceId)
      })
    : undefined
  const localPriceId = priceIdMeta ?? localPrice?.id
  const localPlanId = planId ?? localPrice?.planId

  if (!localPlanId || !localPriceId) {
    console.warn('[stripe-webhook] cannot resolve plan/price', sub.id)
    return
  }

  const status = STRIPE_TO_LOCAL_STATUS[sub.status] ?? 'incomplete'
  const periodStart = toDate(
    (sub as unknown as { current_period_start?: number })
      .current_period_start ?? sub.items.data[0]?.current_period_start
  )
  const periodEnd = toDate(
    (sub as unknown as { current_period_end?: number }).current_period_end ??
      sub.items.data[0]?.current_period_end
  )
  const trialEndsAt = toDate(sub.trial_end ?? null)
  const canceledAt = toDate(sub.canceled_at ?? null)

  const existing = await db.query.subscriptionsTable.findFirst({
    where: eq(subscriptionsTable.gatewaySubscriptionId, sub.id)
  })

  if (existing) {
    await db
      .update(subscriptionsTable)
      .set({
        planId: localPlanId,
        priceId: localPriceId,
        paymentGatewayId,
        status,
        currentPeriodStart: periodStart ?? existing.currentPeriodStart,
        currentPeriodEnd: periodEnd ?? existing.currentPeriodEnd,
        trialEndsAt,
        canceledAt,
        cancelAtPeriodEnd: !!sub.cancel_at_period_end
      })
      .where(eq(subscriptionsTable.id, existing.id))
    return
  }

  // Replace any prior trial / live subscription for this user.
  await db
    .delete(subscriptionsTable)
    .where(
      and(
        eq(subscriptionsTable.userId, userId),
        eq(subscriptionsTable.status, 'trialing')
      )
    )

  await db.insert(subscriptionsTable).values({
    userId,
    planId: localPlanId,
    priceId: localPriceId,
    paymentGatewayId,
    gatewaySubscriptionId: sub.id,
    status,
    currentPeriodStart: periodStart ?? new Date(),
    currentPeriodEnd: periodEnd ?? new Date(),
    trialEndsAt,
    canceledAt,
    cancelAtPeriodEnd: !!sub.cancel_at_period_end
  })
}

async function resolveUserIdFromStripeCustomer(
  customer: string | Stripe.Customer | Stripe.DeletedCustomer | null
): Promise<string | null> {
  const customerId =
    typeof customer === 'string' ? customer : (customer?.id ?? null)
  if (!customerId) return null
  const user = await db.query.usersTable.findFirst({
    where: eq(usersTable.stripeCustomerId, customerId),
    columns: { id: true }
  })
  return user?.id ?? null
}

async function recordInvoice(
  invoice: Stripe.Invoice,
  paymentGatewayId: string,
  eventId: string
) {
  const subId = (invoice as unknown as { subscription?: string | null })
    .subscription
  if (!subId || typeof subId !== 'string') return
  const localSub = await db.query.subscriptionsTable.findFirst({
    where: eq(subscriptionsTable.gatewaySubscriptionId, subId)
  })
  if (!localSub) return

  const chargeId = (invoice as unknown as { charge?: string | null }).charge
  if (!chargeId || typeof chargeId !== 'string') return

  await db
    .insert(subscriptionInvoicesTable)
    .values({
      subscriptionId: localSub.id,
      userId: localSub.userId,
      paymentGatewayId,
      planId: localSub.planId,
      priceId: localSub.priceId!,
      gatewayProvider: 'Stripe',
      gatewayChargeId: chargeId,
      gatewayInvoiceId: invoice.id ?? null,
      gatewayEventId: eventId,
      currencyCode: (invoice.currency ?? 'usd').toUpperCase(),
      subtotalAmountInSmallestUnit: invoice.subtotal ?? 0,
      taxAmountInSmallestUnit:
        (invoice as unknown as { tax?: number | null }).tax ?? 0,
      totalAmountInSmallestUnit: invoice.total ?? 0,
      status: invoice.status ?? 'open',
      periodStart: toDate(invoice.period_start) ?? new Date(),
      periodEnd: toDate(invoice.period_end) ?? new Date(),
      paidAt:
        invoice.status === 'paid'
          ? (toDate(
              (
                invoice as unknown as {
                  status_transitions?: { paid_at?: number }
                }
              ).status_transitions?.paid_at ?? null
            ) ?? new Date())
          : null,
      metadata: invoice.metadata ?? {}
    })
    .onConflictDoNothing()
}

export async function POST(request: Request) {
  const gateway = await getGlobalGateway('Stripe')
  if (!gateway) {
    return NextResponse.json(
      { error: 'Stripe gateway not configured' },
      { status: 500 }
    )
  }

  const stripe = StripeClient(gateway.secret)
  const signature = (await headers()).get('stripe-signature')
  if (!signature) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 400 })
  }

  const body = await request.text()
  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(
      body,
      signature,
      gateway.webhookSecret
    )
  } catch (err) {
    console.error('[stripe-webhook] signature verification failed', err)
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  try {
    switch (event.type) {
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await upsertFromStripeSubscription(
          event.data.object as Stripe.Subscription,
          gateway.id
        )
        break
      case 'invoice.payment_succeeded':
      case 'invoice.payment_failed':
        await recordInvoice(
          event.data.object as Stripe.Invoice,
          gateway.id,
          event.id
        )
        break
      default:
        break
    }
    return NextResponse.json({ received: true })
  } catch (err) {
    console.error('[stripe-webhook] handler error', event.type, err)
    return NextResponse.json({ error: 'Handler error' }, { status: 500 })
  }
}
