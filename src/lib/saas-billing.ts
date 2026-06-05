import { and, desc, eq, gt, or } from 'drizzle-orm'
import { db } from '~/db'
import {
  plansTable,
  restaurantsTable,
  subscriptionInvoicesTable,
  subscriptionsTable
} from '~/db/schema'
import { env } from '~/env'
import { RazorpayClient } from './razorpay'

const TRIAL_DAYS = 1

export function getPlatformRazorpay() {
  return {
    keyId: env.RAZORPAY_KEY_ID,
    keySecret: env.RAZORPAY_KEY_SECRET,
    webhookSecret: env.RAZORPAY_WEBHOOK_SECRET
  }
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
  restaurantId: string
): Promise<string> {
  const restaurant = await db.query.restaurantsTable.findFirst({
    where: eq(restaurantsTable.id, restaurantId),
    columns: {
      id: true,
      name: true,
      email: true,
      billingEmail: true,
      phone: true,
      slug: true,
      razorpayCustomerId: true
    }
  })
  if (!restaurant) throw new Error('Restaurant not found.')
  if (restaurant.razorpayCustomerId) return restaurant.razorpayCustomerId

  const { keyId, keySecret } = getPlatformRazorpay()
  const razorpay = RazorpayClient(keyId, keySecret)

  const email =
    restaurant.billingEmail ??
    restaurant.email ??
    `billing+${restaurant.slug}@twilighthalo.com`

  let customerId: string
  try {
    const customer = await razorpay.customers.create({
      name: restaurant.name,
      email,
      contact: restaurant.phone || undefined,
      fail_existing: 0,
      notes: { restaurantId: restaurant.id }
    })
    customerId = customer.id
  } catch (err: any) {
    if (err?.error?.description?.includes('Customer already exists')) {
      const existing = await fetchRazorpayCustomerByEmail(
        email,
        keyId,
        keySecret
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
    .update(restaurantsTable)
    .set({ razorpayCustomerId: customerId })
    .where(eq(restaurantsTable.id, restaurant.id))

  return customerId
}

export async function getCurrentSubscription(restaurantId: string) {
  return await db.query.subscriptionsTable.findFirst({
    where: and(
      eq(subscriptionsTable.restaurantId, restaurantId),
      or(
        eq(subscriptionsTable.status, 'active'),
        eq(subscriptionsTable.status, 'trialing'),
        eq(subscriptionsTable.status, 'past_due'),
        eq(subscriptionsTable.status, 'incomplete')
      )
    ),
    with: {
      plan: true,
      price: true
    },
    orderBy: [desc(subscriptionsTable.createdAt)]
  })
}

export async function getInvoiceHistory(restaurantId: string, limit = 12) {
  return await db.query.subscriptionInvoicesTable.findMany({
    where: eq(subscriptionInvoicesTable.restaurantId, restaurantId),
    orderBy: [desc(subscriptionInvoicesTable.createdAt)],
    limit,
    with: {
      plan: { columns: { name: true } },
      price: { columns: { cycle: true, currencyCode: true } }
    }
  })
}

export async function grantTrial(restaurantId: string): Promise<void> {
  const existing = await db.query.subscriptionsTable.findFirst({
    where: and(
      eq(subscriptionsTable.restaurantId, restaurantId),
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
      `[saas-billing] grantTrial skipped - no active trial plan for restaurant ${restaurantId}`
    )
    return
  }

  const now = new Date()
  const trialEnd = new Date(now.getTime() + TRIAL_DAYS * 24 * 60 * 60 * 1000)

  await db.insert(subscriptionsTable).values({
    restaurantId,
    planId: trialPlan.id,
    status: 'trialing',
    currentPeriodStart: now,
    currentPeriodEnd: trialEnd,
    trialEndsAt: trialEnd
  })
}
