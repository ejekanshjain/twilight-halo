/**
 * @fileoverview Postgres enum definitions for the application database.
 *
 * Each exported constant maps to a Postgres `CREATE TYPE ... AS ENUM` and is
 * referenced by one or more table columns in `schema.ts`.
 *
 * @module db/enums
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
  'admin',
  'staff'
])

export const restaurantInvitationStatusEnum = pgEnum(
  'restaurant_invitation_status_enum',
  ['pending', 'accepted', 'revoked', 'expired', 'declined']
)

export const guestFieldModeEnum = pgEnum('guest_field_mode_enum', [
  'required',
  'optional',
  'off'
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

// ─── Tax & pricing enums ────────────────────────────────────────────────────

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

/**
 * How an order-level charge is priced: a percentage of the items, or a fixed
 * amount. What a percentage is taken on reuses `discountApplyEnum`.
 */
export const chargeTypeEnum = pgEnum('charge_type_enum', ['percentage', 'flat'])

/** Where tax rounding happens: per line, or once per rate per invoice. */
export const taxRoundingEnum = pgEnum('tax_rounding_enum', ['line', 'invoice'])

/** Rounding mode for tax components and discounts. */
export const roundingModeEnum = pgEnum('rounding_mode_enum', [
  'half_up',
  'down',
  'up'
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

export const salesOrderStatusEnum = pgEnum('sales_order_status_enum', [
  'pending',
  'preparing',
  'ready',
  'completed',
  'cancelled'
])

export const salesOrderSourceEnum = pgEnum('sales_order_source_enum', [
  'qr',
  'staff'
])

// ─── Invoice & payment enums ────────────────────────────────────────────────────

export const invoiceStatusEnum = pgEnum('invoice_status_enum', [
  'issued',
  'voided'
])

export const invoiceSettlementStatusEnum = pgEnum(
  'invoice_settlement_status_enum',
  ['unpaid', 'partially_paid', 'paid']
)

export const invoiceRefundStatusEnum = pgEnum('invoice_refund_status_enum', [
  'none',
  'partially_refunded',
  'fully_refunded'
])

export const paymentStatusEnum = pgEnum('payment_status_enum', [
  'completed',
  'voided',
  'partially_refunded',
  'refunded'
])

export const paymentMethodEnum = pgEnum('payment_method_enum', [
  'cash',
  'card',
  'upi',
  'bank_transfer',
  'other'
])
