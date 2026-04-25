import { and, asc, eq } from 'drizzle-orm'
import { db } from '~/db'
import { plansTable } from '~/db/schema'

export type PublicPlanPrice = {
  id: string
  currencyCode: string
  cycle: string
  displayAmount: string
}

type PublicPlanFeatureValue = boolean | number

export type PublicPlan = {
  id: string
  name: string
  description: string | null
  popular: boolean
  features: Record<string, PublicPlanFeatureValue>
  prices: PublicPlanPrice[]
}

export async function getPublicPlans(): Promise<PublicPlan[]> {
  const plansData = await db.query.plansTable.findMany({
    where: and(eq(plansTable.isActive, true), eq(plansTable.hidden, false)),
    orderBy: [asc(plansTable.sortOrder)],
    with: {
      prices: true
    }
  })

  return plansData.map(plan => ({
    id: plan.id,
    name: plan.name,
    description: plan.description,
    popular: plan.popular,
    features: {
      enable_menu_management: true,
      enable_qr_menu: true,
      max_restaurants: plan.maxRestaurants,
      max_tables_per_restaurant: plan.maxTablesPerRestaurant,
      max_menu_items: plan.maxMenuItems,
      max_staff_users: plan.maxStaffUsers,
      max_orders_per_month: plan.maxOrdersPerMonth,
      enable_theme: plan.enableTheme,
      enable_ordering: plan.enableOrdering,
      enable_invoice_generation: plan.enableInvoicing,
      enable_payments: plan.enablePayments,
      enable_email_integration: plan.enableEmailIntegration,
      enable_whatsapp_integration: plan.enableWhatsappIntegration
    },
    prices: plan.prices.map(price => ({
      id: price.id,
      currencyCode: price.currencyCode,
      cycle: price.cycle,
      displayAmount: price.displayAmount
    }))
  }))
}
