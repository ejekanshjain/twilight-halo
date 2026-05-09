import { and, desc, eq, gt, isNull, or } from 'drizzle-orm'
import { db, type DbTx } from '~/db'
import {
  paymentGatewaysTable,
  plansTable,
  subscriptionInvoicesTable,
  subscriptionsTable,
  usersTable,
  type PaymentGatewayConfig
} from '~/db/schema'
import { decryptGatewaySecret } from './payment-gateway-crypto'
import { RazorpayClient } from './razorpay'
import { StripeClient } from './stripe'

const TRIAL_DAYS = 90

export type GatewayIntegration = 'Stripe' | 'Razorpay'

export type DecryptedGateway = {
  id: string
  integration: GatewayIntegration
  configId: string
  secret: string
  webhookSecret: string
}

export async function getGlobalGateway(
  integration: GatewayIntegration,
  tx: DbTx | typeof db = db
): Promise<DecryptedGateway | null> {
  const row = await tx.query.paymentGatewaysTable.findFirst({
    where: and(
      isNull(paymentGatewaysTable.restaurantId),
      eq(paymentGatewaysTable.integration, integration),
      eq(paymentGatewaysTable.isActive, true)
    )
  })
  if (!row) return null
  const config = row.config as PaymentGatewayConfig
  return {
    id: row.id,
    integration,
    configId: config.id,
    secret: decryptGatewaySecret(config.secret),
    webhookSecret: decryptGatewaySecret(config.webhookSecret)
  }
}

export async function getOrCreateStripeCustomer(
  userId: string
): Promise<{ stripeCustomerId: string; gateway: DecryptedGateway }> {
  const gateway = await getGlobalGateway('Stripe')
  if (!gateway) {
    throw new Error('Stripe billing is not configured.')
  }
  const user = await db.query.usersTable.findFirst({
    where: eq(usersTable.id, userId),
    columns: {
      id: true,
      email: true,
      name: true,
      stripeCustomerId: true
    }
  })
  if (!user) throw new Error('User not found.')
  if (user.stripeCustomerId) {
    return { stripeCustomerId: user.stripeCustomerId, gateway }
  }
  const stripe = StripeClient(gateway.secret)
  const customer = await stripe.customers.create({
    email: user.email,
    name: user.name,
    metadata: { userId: user.id }
  })
  await db
    .update(usersTable)
    .set({ stripeCustomerId: customer.id })
    .where(eq(usersTable.id, user.id))
  return { stripeCustomerId: customer.id, gateway }
}

async function fetchRazorpayCustomerByEmail(
  email: string,
  keyId: string,
  secret: string
): Promise<string | null> {
  const auth = Buffer.from(`${keyId}:${secret}`).toString('base64')
  const res = await fetch(
    `https://api.razorpay.com/v1/customers?email=${encodeURIComponent(email)}&count=1`,
    { headers: { Authorization: `Basic ${auth}` } }
  )
  if (!res.ok) return null
  const data = (await res.json()) as { items?: { id: string }[] }
  return data.items?.[0]?.id ?? null
}

export async function getOrCreateRazorpayCustomer(
  userId: string
): Promise<{ razorpayCustomerId: string; gateway: DecryptedGateway }> {
  const gateway = await getGlobalGateway('Razorpay')
  if (!gateway) {
    throw new Error('Razorpay billing is not configured.')
  }
  const user = await db.query.usersTable.findFirst({
    where: eq(usersTable.id, userId),
    columns: {
      id: true,
      email: true,
      name: true,
      phone: true,
      razorpayCustomerId: true
    }
  })
  if (!user) throw new Error('User not found.')
  if (user.razorpayCustomerId) {
    return { razorpayCustomerId: user.razorpayCustomerId, gateway }
  }
  const razorpay = RazorpayClient(gateway.configId, gateway.secret)
  let customerId: string
  try {
    const customer = await razorpay.customers.create({
      name: user.name,
      email: user.email,
      contact: user.phone || undefined,
      fail_existing: 0,
      notes: { userId: user.id }
    })
    customerId = customer.id
  } catch (err: any) {
    if (err?.error?.description?.includes('Customer already exists')) {
      const existing = await fetchRazorpayCustomerByEmail(
        user.email,
        gateway.configId,
        gateway.secret
      )
      if (!existing)
        throw new Error(
          'Razorpay customer already exists but could not be retrieved.'
        )
      customerId = existing
    } else {
      throw err
    }
  }
  await db
    .update(usersTable)
    .set({ razorpayCustomerId: customerId })
    .where(eq(usersTable.id, user.id))
  return { razorpayCustomerId: customerId, gateway }
}

export async function getCurrentSubscription(userId: string) {
  return await db.query.subscriptionsTable.findFirst({
    where: and(
      eq(subscriptionsTable.userId, userId),
      or(
        eq(subscriptionsTable.status, 'active'),
        eq(subscriptionsTable.status, 'trialing'),
        eq(subscriptionsTable.status, 'past_due'),
        eq(subscriptionsTable.status, 'incomplete')
      )
    ),
    with: {
      plan: true,
      price: true,
      paymentGateway: true
    },
    orderBy: [desc(subscriptionsTable.createdAt)]
  })
}

export function pickGatewayForPrice(price: {
  stripePriceId: string | null
  razorpayPlanId: string | null
}): GatewayIntegration {
  if (price.razorpayPlanId) return 'Razorpay'
  if (price.stripePriceId) return 'Stripe'
  throw new Error('Plan price is not configured for any payment gateway.')
}

export async function getInvoiceHistory(userId: string, limit = 12) {
  return await db.query.subscriptionInvoicesTable.findMany({
    where: eq(subscriptionInvoicesTable.userId, userId),
    orderBy: [desc(subscriptionInvoicesTable.createdAt)],
    limit,
    with: {
      plan: { columns: { name: true } },
      price: { columns: { cycle: true, currencyCode: true } }
    }
  })
}

export async function grantTrial(userId: string): Promise<void> {
  const existing = await db.query.subscriptionsTable.findFirst({
    where: and(
      eq(subscriptionsTable.userId, userId),
      gt(subscriptionsTable.currentPeriodEnd, new Date())
    )
  })
  if (existing) return

  const trialPlan = await db.query.plansTable.findFirst({
    where: and(eq(plansTable.trial, true), eq(plansTable.isActive, true)),
    columns: { id: true }
  })
  if (!trialPlan) {
    console.warn(
      `[saas-billing] grantTrial skipped - no active trial plan for user ${userId}`
    )
    return
  }

  const now = new Date()
  const trialEnd = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000)

  await db.insert(subscriptionsTable).values({
    userId,
    planId: trialPlan.id,
    status: 'trialing',
    currentPeriodStart: now,
    currentPeriodEnd: trialEnd,
    trialEndsAt: trialEnd
  })
}
