/**
 * @fileoverview Postgres enum definitions for the application database.
 *
 * Each exported constant maps to a Postgres `CREATE TYPE ... AS ENUM` and is
 * referenced by one or more table columns in `schema.ts`.
 */
import { pgEnum } from 'drizzle-orm/pg-core'

// ─── Plan enums ────────────────────────────────────────────────────

export const billingCycleEnum = pgEnum('billing_cycle_enum', [
  'monthly',
  'annual'
])

export const subscriptionStatusEnum = pgEnum('subscription_status_enum', [
  'trialing',
  'active',
  'past_due',
  'canceled',
  'incomplete',
  'unpaid'
])

// ─── Restaurant enums ────────────────────────────────────────────────────
export const restaurantUserRoleEnum = pgEnum('restaurant_user_role_enum', [
  'owner',
  'admin',
  'staff'
])

export const restaurantInvitationStatusEnum = pgEnum(
  'restaurant_invitation_status_enum',
  ['pending', 'accepted', 'revoked', 'expired']
)

// ─── Menu Item enums ────────────────────────────────────────────────────

export const menuItemStatusEnum = pgEnum('menu_item_status_enum', [
  'draft',
  'active',
  'archived'
])

export const menuItemTypeEnum = pgEnum('menu_item_type_enum', [
  'veg',
  'non_veg',
  'egg',
  'vegan'
])

// ─── Tax & pricing enums ─────────────────────────────────────────────────────

export const discountTypeEnum = pgEnum('discount_type_enum', [
  'percentage',
  'flat'
])

export const discountApplyEnum = pgEnum('discount_apply_enum', [
  'before_tax',
  'after_tax'
])

export const taxCalculationTypeEnum = pgEnum('tax_calculation_type_enum', [
  'exclusive',
  'inclusive'
])

export const taxExemptionTypeEnum = pgEnum('tax_exemption_type_enum', [
  'none',
  'percentage',
  'amount'
])

// ─── Payment gateway enums ───────────────────────────────────────────────────

export const paymentGatewayIntegrationEnum = pgEnum(
  'payment_gateway_integration_enum',
  ['Razorpay', 'Stripe']
)

// ─── Support ticket enums ────────────────────────────────────────────────────

export const supportTicketStatusEnum = pgEnum('support_ticket_status_enum', [
  'open',
  'in_progress',
  'waiting_customer',
  'resolved',
  'closed'
])

export const supportTicketPriorityEnum = pgEnum(
  'support_ticket_priority_enum',
  ['low', 'medium', 'high', 'urgent']
)

export const salesOrderStatusEnum = pgEnum('sales_order_status_enum', [
  'pending',
  'preparing',
  'ready',
  'completed',
  'cancelled'
])
