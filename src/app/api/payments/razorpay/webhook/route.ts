import { createHmac, timingSafeEqual } from 'crypto'
import { and, eq } from 'drizzle-orm'
import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { db } from '~/db'
import {
  planPricesTable,
  restaurantsTable,
  subscriptionInvoicesTable,
  subscriptionsTable
} from '~/db/schema'
import { getPlatformRazorpay } from '~/lib/saas-billing'

const RZP_TO_LOCAL_STATUS: Record<
  string,
  'trialing' | 'active' | 'past_due' | 'canceled' | 'incomplete' | 'unpaid'
> = {
  created: 'incomplete',
  authenticated: 'incomplete',
  active: 'active',
  pending: 'past_due',
  halted: 'past_due',
  cancelled: 'canceled',
  completed: 'canceled',
  expired: 'canceled'
}

function verifySignature(body: string, signature: string, secret: string) {
  const expected = createHmac('sha256', secret).update(body).digest('hex')
  const a = Buffer.from(expected, 'utf8')
  const b = Buffer.from(signature, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

type RzpSubscriptionEntity = {
  id: string
  customer_id?: string
  plan_id: string
  status: string
  current_start?: number
  current_end?: number
  charge_at?: number
  start_at?: number
  end_at?: number
  notes?: Record<string, string>
}

type RzpPaymentEntity = {
  id: string
  amount: number
  currency: string
  status: string
  invoice_id?: string | null
  notes?: Record<string, string>
}

function toDate(unix?: number | null): Date | null {
  if (!unix) return null
  return new Date(unix * 1000)
}

async function resolveRestaurantId(
  customerId: string | undefined,
  notes?: Record<string, string>
): Promise<string | null> {
  if (notes?.restaurantId) return notes.restaurantId
  if (!customerId) return null
  const restaurant = await db.query.restaurantsTable.findFirst({
    where: eq(restaurantsTable.razorpayCustomerId, customerId),
    columns: { id: true }
  })
  return restaurant?.id ?? null
}

async function upsertFromSubscription(entity: RzpSubscriptionEntity) {
  const restaurantId = await resolveRestaurantId(
    entity.customer_id,
    entity.notes
  )
  if (!restaurantId) {
    console.warn('[razorpay-webhook] no restaurant for subscription', entity.id)
    return
  }

  const localPrice = await db.query.planPricesTable.findFirst({
    where: eq(planPricesTable.razorpayPlanId, entity.plan_id)
  })
  const localPlanId = entity.notes?.planId ?? localPrice?.planId
  const localPriceId = entity.notes?.priceId ?? localPrice?.id

  if (!localPlanId || !localPriceId) {
    console.warn('[razorpay-webhook] cannot resolve plan/price', entity.id)
    return
  }

  const status = RZP_TO_LOCAL_STATUS[entity.status] ?? 'incomplete'
  const periodStart =
    toDate(entity.current_start) ?? toDate(entity.start_at) ?? new Date()
  const periodEnd =
    toDate(entity.current_end) ??
    toDate(entity.charge_at) ??
    toDate(entity.end_at) ??
    new Date()

  const graceEndsAt =
    status === 'past_due'
      ? new Date(periodEnd.getTime() + 24 * 60 * 60 * 1000)
      : null

  const existing = await db.query.subscriptionsTable.findFirst({
    where: eq(subscriptionsTable.gatewaySubscriptionId, entity.id)
  })

  if (existing) {
    await db
      .update(subscriptionsTable)
      .set({
        planId: localPlanId,
        priceId: localPriceId,
        status,
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        graceEndsAt: status === 'past_due' ? graceEndsAt : null,
        canceledAt: status === 'canceled' ? new Date() : existing.canceledAt
      })
      .where(eq(subscriptionsTable.id, existing.id))
    return
  }

  // Replace any prior trial subscription for this restaurant.
  await db
    .delete(subscriptionsTable)
    .where(
      and(
        eq(subscriptionsTable.restaurantId, restaurantId),
        eq(subscriptionsTable.status, 'trialing')
      )
    )

  await db.insert(subscriptionsTable).values({
    restaurantId,
    planId: localPlanId,
    priceId: localPriceId,
    gatewaySubscriptionId: entity.id,
    status,
    currentPeriodStart: periodStart,
    currentPeriodEnd: periodEnd,
    graceEndsAt: status === 'past_due' ? graceEndsAt : null
  })
}

async function recordPayment(
  payment: RzpPaymentEntity,
  subscription: RzpSubscriptionEntity | undefined,
  eventId: string
) {
  const subId =
    subscription?.id ?? (payment.notes?.subscriptionId as string | undefined)
  if (!subId) return
  const localSub = await db.query.subscriptionsTable.findFirst({
    where: eq(subscriptionsTable.gatewaySubscriptionId, subId)
  })
  if (!localSub) return

  await db
    .insert(subscriptionInvoicesTable)
    .values({
      subscriptionId: localSub.id,
      restaurantId: localSub.restaurantId,
      planId: localSub.planId,
      priceId: localSub.priceId!,
      gatewayProvider: 'Razorpay',
      gatewayChargeId: payment.id,
      gatewayInvoiceId: payment.invoice_id ?? null,
      gatewayEventId: eventId,
      currencyCode: payment.currency.toUpperCase(),
      subtotalAmountInSmallestUnit: payment.amount,
      taxAmountInSmallestUnit: 0,
      totalAmountInSmallestUnit: payment.amount,
      status: payment.status === 'captured' ? 'paid' : payment.status,
      periodStart: localSub.currentPeriodStart,
      periodEnd: localSub.currentPeriodEnd,
      paidAt: payment.status === 'captured' ? new Date() : null,
      metadata: payment.notes ?? {}
    })
    .onConflictDoNothing()
}

export async function POST(request: Request) {
  const { webhookSecret } = getPlatformRazorpay()

  const signature = (await headers()).get('x-razorpay-signature')
  if (!signature) {
    return NextResponse.json({ error: 'Missing signature' }, { status: 400 })
  }
  const body = await request.text()
  if (!verifySignature(body, signature, webhookSecret)) {
    return NextResponse.json({ error: 'Invalid signature' }, { status: 400 })
  }

  let payload: {
    event: string
    payload: {
      subscription?: { entity: RzpSubscriptionEntity }
      payment?: { entity: RzpPaymentEntity }
    }
    id?: string
    created_at?: number
  }
  try {
    payload = JSON.parse(body)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const eventId =
    payload.id ?? `${payload.event}-${payload.created_at ?? Date.now()}`

  try {
    const subscription = payload.payload?.subscription?.entity
    const payment = payload.payload?.payment?.entity

    switch (payload.event) {
      case 'subscription.activated':
      case 'subscription.charged':
      case 'subscription.completed':
      case 'subscription.cancelled':
      case 'subscription.halted':
      case 'subscription.pending':
      case 'subscription.updated':
        if (subscription) {
          await upsertFromSubscription(subscription)
        }
        if (payment && payload.event === 'subscription.charged') {
          await recordPayment(payment, subscription, eventId)
        }
        break
      case 'payment.failed':
        if (subscription && payment) {
          await recordPayment(payment, subscription, eventId)
        }
        break
      default:
        break
    }

    return NextResponse.json({ received: true })
  } catch (err) {
    console.error('[razorpay-webhook] handler error', payload.event, err)
    return NextResponse.json({ error: 'Handler error' }, { status: 500 })
  }
}
