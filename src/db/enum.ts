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

// ─── Restaurant enums ────────────────────────────────────────────────────
export const restaurantUserRoleEnum = pgEnum('restaurant_user_role_enum', [
  'owner',
  'staff'
])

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

export const gstApplicableRuleEnum = pgEnum('gst_applicable_rule_enum', [
  'interstate',
  'intrastate'
])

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
  ['Test', 'Razorpay', 'Stripe']
)

// ─── Menu appearance enums ─────────────────────────────────────────────────

export const defaultTheme = pgEnum('default_theme_enum', [
  'system',
  'light',
  'dark'
])

export const colorThemeEnum = pgEnum('color_theme_enum', [
  'bubblegum',
  'caffeine',
  'cosmic-night',
  'cyberpunk',
  'default',
  'ocean-breeze',
  'pastel-dreams',
  'sunset-horizon',
  'tangerine'
])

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
