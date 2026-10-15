import 'server-only'

import { and, asc, desc, eq, lte } from 'drizzle-orm'
import { db } from '~/db'
import { planPricesTable, plansTable } from '~/db/schema'
import type { PublicPlan, PublicPlanPrice } from '~/lib/public-pricing-client'

export type { PublicPlan, PublicPlanPrice } from '~/lib/public-pricing-client'

export async function getPublicPlans(): Promise<PublicPlan[]> {
  const now = new Date()

  const plansData = await db.query.plansTable.findMany({
    where: and(
      eq(plansTable.isActive, true),
      eq(plansTable.hidden, false),
      eq(plansTable.trial, false)
    ),
    orderBy: [asc(plansTable.sortOrder)],
    with: {
      prices: {
        where: lte(planPricesTable.effectiveFrom, now),
        orderBy: [desc(planPricesTable.effectiveFrom)]
      }
    }
  })

  return plansData.map(plan => {
    const seen = new Set<string>()
    const prices: PublicPlanPrice[] = []
    for (const price of plan.prices) {
      const key = `${price.currencyCode}:${price.cycle}`
      if (seen.has(key)) continue
      seen.add(key)
      prices.push({
        id: price.id,
        currencyCode: price.currencyCode,
        cycle: price.cycle,
        displayAmount: price.displayAmount
      })
    }

    return {
      id: plan.id,
      name: plan.name,
      description: plan.description,
      popular: plan.popular,
      features: {
        enable_menu_management: true,
        enable_qr_menu: true,
        max_tables: plan.maxTables,
        max_menu_items: plan.maxMenuItems,
        max_staff_users: plan.maxStaffUsers,
        enable_reviews: true,
        enable_analytics: true,
        max_orders_per_month: plan.maxOrdersPerMonth,
        max_storage_mb: plan.maxStorageMb,
        enable_theme: plan.enableTheme,
        enable_ordering: plan.enableOrdering,
        enable_invoice_generation: plan.enableInvoicing,
        enable_payments: plan.enablePayments,
        enable_ai_tool_access: plan.enableAiTools
      },
      prices
    }
  })
}
