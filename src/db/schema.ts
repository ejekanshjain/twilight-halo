/**
 * @fileoverview Drizzle ORM table definitions for the application database.
 *
 * All Postgres enums live in `./enum.ts` and reusable column helpers
 * (CUID IDs, timestamps, decimals, etc.) live in `./common.ts`.
 * This file focuses solely on table structure and indexes.
 */
import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  decimal,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  unique,
  uniqueIndex,
  varchar
} from 'drizzle-orm/pg-core'
import type { RestaurantTheme } from '~/lib/theme'
import { commonFieldDefs } from './common'
import {
  billingCycleEnum,
  discountApplyEnum,
  discountTypeEnum,
  menuItemStatusEnum,
  menuItemTypeEnum,
  paymentGatewayIntegrationEnum,
  restaurantInvitationStatusEnum,
  restaurantUserRoleEnum,
  salesOrderStatusEnum,
  subscriptionStatusEnum,
  supportTicketPriorityEnum,
  supportTicketStatusEnum,
  taxCalculationTypeEnum,
  taxExemptionTypeEnum
} from './enum'

export * from './enum'

export const usersTable = pgTable('users', {
  id: commonFieldDefs.id('user'),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  emailVerified: boolean('email_verified').default(false).notNull(),
  image: text('image'),
  role: text('role'),
  banned: boolean('banned').default(false),
  banReason: text('ban_reason'),
  banExpires: commonFieldDefs.date('ban_expires'),
  phone: varchar('phone', { length: 20 }).unique(),

  stripeCustomerId: varchar('stripe_customer_id', { length: 255 }).unique(),
  razorpayCustomerId: varchar('razorpay_customer_id', { length: 255 }).unique(),
  ...commonFieldDefs.dates
})

export const sessionsTable = pgTable(
  'sessions',
  {
    id: commonFieldDefs.id('session'),
    expiresAt: commonFieldDefs.date('expires_at').notNull(),
    token: text('token').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    impersonatedBy: text('impersonated_by'),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.userId)]
)

export const accountsTable = pgTable(
  'accounts',
  {
    id: commonFieldDefs.id('account'),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: commonFieldDefs.date('access_token_expires_at'),
    refreshTokenExpiresAt: commonFieldDefs.date('refresh_token_expires_at'),
    scope: text('scope'),
    password: text('password'),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.userId)]
)

export const verificationsTable = pgTable(
  'verifications',
  {
    id: commonFieldDefs.id('verification'),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: commonFieldDefs.date('expires_at').notNull(),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.identifier)]
)

export const plansTable = pgTable(
  'plans',
  {
    id: commonFieldDefs.id('plan'),
    name: varchar('name').notNull(),
    code: varchar('code').notNull().unique(),
    description: text('description'),
    isActive: commonFieldDefs.isActive,
    sortOrder: integer('sort_order').notNull().default(0),
    popular: boolean('popular').notNull().default(false),
    hidden: boolean('hidden').notNull().default(false),
    trial: boolean('trial').notNull().default(false),

    maxRestaurants: integer('max_restaurants').notNull().default(1),
    maxTablesPerRestaurant: integer('max_tables_per_restaurant')
      .notNull()
      .default(20),
    maxMenuItems: integer('max_menu_items').notNull().default(50),
    maxStaffUsers: integer('max_staff_users').notNull().default(5),
    maxOrdersPerMonth: integer('max_orders_per_month').notNull().default(0),

    enableTheme: boolean('enable_theme').notNull().default(false),
    enableOrdering: boolean('enable_ordering').notNull().default(false),
    enableInvoicing: boolean('enable_invoicing').notNull().default(false),
    enablePayments: boolean('enable_payments').notNull().default(false),
    enableEmailIntegration: boolean('enable_email_integration')
      .notNull()
      .default(false),
    enableWhatsappIntegration: boolean('enable_whatsapp_integration')
      .notNull()
      .default(false),
    ...commonFieldDefs.dates
  },
  table => [
    uniqueIndex('plans_single_trial_plan_idx')
      .on(table.trial)
      .where(sql`${table.trial} = true`)
  ]
)

export const planPricesTable = pgTable(
  'plan_prices',
  {
    id: commonFieldDefs.id('plan_price'),
    planId: varchar('plan_id')
      .notNull()
      .references(() => plansTable.id, { onDelete: 'cascade' }),
    currencyCode: varchar('currency_code', { length: 3 }).notNull(),
    cycle: billingCycleEnum('cycle').notNull().default('monthly'),
    amountInSmallestUnit: integer('amount_in_smallest_unit').notNull(),
    displayAmount: decimal('display_amount', {
      precision: 10,
      scale: 2
    }).notNull(),
    effectiveFrom: commonFieldDefs.date('effective_from').notNull(),

    stripePriceId: varchar('stripe_price_id'),
    razorpayPlanId: varchar('razorpay_plan_id'),

    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.planId),
    index().on(table.effectiveFrom),
    check(
      'plan_stripe_or_razorpay_id',
      sql`(stripe_price_id IS NOT NULL) OR (razorpay_plan_id IS NOT NULL)`
    )
  ]
)

export const subscriptionsTable = pgTable(
  'subscriptions',
  {
    id: commonFieldDefs.id('subscription'),
    userId: text('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    paymentGatewayId: varchar('payment_gateway_id').references(
      () => paymentGatewaysTable.id
    ),
    planId: varchar('plan_id')
      .notNull()
      .references(() => plansTable.id),
    priceId: varchar('price_id').references(() => planPricesTable.id),
    gatewaySubscriptionId: varchar('gateway_subscription_id', { length: 255 }),
    status: subscriptionStatusEnum('status').notNull(),
    currentPeriodStart: commonFieldDefs.date('current_period_start').notNull(),
    currentPeriodEnd: commonFieldDefs.date('current_period_end').notNull(),
    trialEndsAt: commonFieldDefs.date('trial_ends_at'),
    canceledAt: commonFieldDefs.date('canceled_at'),
    cancelAtPeriodEnd: boolean('cancel_at_period_end').default(false).notNull(),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.userId),
    index().on(table.userId, table.status, table.currentPeriodEnd),
    index().on(table.planId),
    index().on(table.priceId),
    index().on(table.paymentGatewayId),
    uniqueIndex('subscriptions_gateway_subscription_id_unique_idx')
      .on(table.gatewaySubscriptionId)
      .where(sql`${table.gatewaySubscriptionId} IS NOT NULL`),
    uniqueIndex('subscriptions_one_live_per_user_idx')
      .on(table.userId)
      .where(
        sql`${table.status} IN ('trialing','active','past_due','incomplete')`
      )
  ]
)

export const subscriptionInvoiceCounterTable = pgTable(
  'subscription_invoice_counter',
  {
    id: integer('id').primaryKey().default(1),
    counter: integer('counter').notNull().default(0)
  }
)

export const subscriptionInvoicesTable = pgTable(
  'subscription_invoices',
  {
    id: commonFieldDefs.id('subscription_invoice'),
    invoiceNumber: varchar('invoice_number')
      .notNull()
      .unique()
      .default(sql`get_next_subscription_invoice_number()`),
    subscriptionId: varchar('subscription_id')
      .notNull()
      .references(() => subscriptionsTable.id, { onDelete: 'cascade' }),
    userId: varchar('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    paymentGatewayId: varchar('payment_gateway_id')
      .notNull()
      .references(() => paymentGatewaysTable.id),
    planId: varchar('plan_id')
      .notNull()
      .references(() => plansTable.id),
    priceId: varchar('price_id')
      .notNull()
      .references(() => planPricesTable.id),

    gatewayProvider:
      paymentGatewayIntegrationEnum('gateway_provider').notNull(),
    gatewayChargeId: varchar('gateway_charge_id', { length: 255 }).notNull(),
    gatewayInvoiceId: varchar('gateway_invoice_id', { length: 255 }),
    gatewayEventId: varchar('gateway_event_id', { length: 255 }),

    currencyCode: varchar('currency_code', { length: 3 }).notNull(),
    subtotalAmountInSmallestUnit: integer(
      'subtotal_amount_in_smallest_unit'
    ).notNull(),
    taxAmountInSmallestUnit: integer('tax_amount_in_smallest_unit').notNull(),
    totalAmountInSmallestUnit: integer(
      'total_amount_in_smallest_unit'
    ).notNull(),
    taxRatePercentSnapshot: decimal('tax_rate_percent_snapshot', {
      precision: 10,
      scale: 4
    }),

    status: varchar('status', { length: 50 }).notNull(),
    periodStart: commonFieldDefs.date('period_start').notNull(),
    periodEnd: commonFieldDefs.date('period_end').notNull(),
    paidAt: commonFieldDefs.date('paid_at'),
    metadata: jsonb('metadata'),
    ...commonFieldDefs.dates
  },
  table => [
    unique().on(table.gatewayChargeId),
    uniqueIndex('subscription_invoices_gateway_event_id_unique_idx')
      .on(table.gatewayEventId)
      .where(sql`${table.gatewayEventId} IS NOT NULL`),
    index().on(table.subscriptionId, table.paidAt),
    index().on(table.userId, table.status),
    index().on(table.paymentGatewayId),
    index().on(table.planId),
    index().on(table.priceId),
    index().on(table.userId, table.createdAt)
  ]
)

export const restaurantsTable = pgTable(
  'restaurants',
  {
    id: commonFieldDefs.id('restaurant'),
    name: varchar('name').notNull(),
    slug: varchar('slug').notNull().unique(),

    phone: varchar('phone', { length: 20 }),
    email: varchar('email'),

    addressLine1: varchar('address_line1').notNull(),
    addressLine2: varchar('address_line2'),
    city: varchar('city', { length: 100 }).notNull(),
    state: varchar('state', { length: 100 }),
    postalCode: varchar('postal_code', { length: 20 }).notNull(),
    country: varchar('country', { length: 100 }).notNull(),

    currencyCode: varchar('currency_code', { length: 3 }).notNull(),
    timezone: varchar('timezone').notNull(),

    enableOrdering: boolean('enable_ordering').notNull().default(false),
    enablePayment: boolean('enable_payment').notNull().default(false),

    // India Tax Fields
    gstin: varchar('gstin'),
    pan: varchar('pan'),

    ownerId: varchar('owner_id')
      .notNull()
      .references(() => usersTable.id),

    logoUrl: text('logo_url'),
    theme: jsonb('theme').$type<RestaurantTheme>(),

    ...commonFieldDefs.dates
  },
  table => [index().on(table.ownerId)]
)

export const restaurantUsersTable = pgTable(
  'restaurant_users',
  {
    id: commonFieldDefs.id('restaurant_user'),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    userId: varchar('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    role: restaurantUserRoleEnum('role').default('staff').notNull(),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    index().on(table.userId),
    uniqueIndex('restaurant_users_restaurant_id_user_id_key').on(
      table.restaurantId,
      table.userId
    )
  ]
)

export const restaurantInvitationsTable = pgTable(
  'restaurant_invitations',
  {
    id: commonFieldDefs.id('restaurant_invitation'),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    email: varchar('email').notNull(),
    role: restaurantUserRoleEnum('role').notNull().default('staff'),
    token: varchar('token').notNull().unique(),
    status: restaurantInvitationStatusEnum('status')
      .notNull()
      .default('pending'),
    invitedById: varchar('invited_by_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    acceptedById: varchar('accepted_by_id').references(() => usersTable.id, {
      onDelete: 'set null'
    }),
    expiresAt: commonFieldDefs.date('expires_at').notNull(),
    acceptedAt: commonFieldDefs.date('accepted_at'),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    index().on(table.email),
    uniqueIndex('restaurant_invitations_pending_email_idx')
      .on(table.restaurantId, table.email)
      .where(sql`${table.status} = 'pending'`)
  ]
)

export const restaurantTablesTable = pgTable(
  'restaurant_tables',
  {
    id: commonFieldDefs.id('restaurant_table'),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    name: varchar('name').notNull(),
    capacity: integer('capacity'),
    slug: varchar('slug').notNull(),
    isActive: commonFieldDefs.isActive,
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    unique().on(table.restaurantId, table.slug)
  ]
)

export type PaymentGatewayConfig = {
  id: string
  secret: string
  webhookSecret: string
}

export const paymentGatewaysTable = pgTable(
  'payment_gateways',
  {
    id: commonFieldDefs.id('payment_gateway'),
    name: varchar('name').notNull(),
    integration: paymentGatewayIntegrationEnum().notNull(),
    config: jsonb('config').$type<PaymentGatewayConfig>().notNull(),
    isActive: commonFieldDefs.isActive,
    restaurantId: varchar('restaurant_id').references(
      () => restaurantsTable.id,
      { onDelete: 'cascade' }
    ),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    index().on(table.integration, table.restaurantId, table.isActive)
  ]
)

export const taxClassesTable = pgTable(
  'tax_classes',
  {
    id: commonFieldDefs.id('tax_class'),
    name: varchar('name').notNull(),
    description: text('description'),
    isDefault: boolean('is_default').notNull().default(false),
    includedInPrice: boolean('included_in_price').notNull().default(false),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.restaurantId)]
)

export const taxRatesTable = pgTable(
  'tax_rates',
  {
    id: commonFieldDefs.id('tax_rate'),
    taxClassId: varchar('tax_class_id')
      .notNull()
      .references(() => taxClassesTable.id),
    name: varchar('name').notNull(),
    rate: decimal('rate', { precision: 10, scale: 4 }).notNull(),
    priority: integer('priority').notNull().default(0),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.taxClassId)]
)

export const menuCategoriesTable = pgTable(
  'menu_categories',
  {
    id: commonFieldDefs.id('menu_category'),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    name: varchar('name').notNull(),
    description: text('description'),
    imageUrl: varchar('image_url'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    unique('menu_categories_restaurant_id_name_key').on(
      table.restaurantId,
      table.name
    )
  ]
)

export const menuItemsTable = pgTable(
  'menu_items',
  {
    id: commonFieldDefs.id('menu_item'),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    name: varchar('name').notNull(),
    status: menuItemStatusEnum('status').notNull().default('draft'),
    type: menuItemTypeEnum('type').notNull(),
    categoryId: varchar('category_id').references(
      () => menuCategoriesTable.id,
      { onDelete: 'set null' }
    ),
    description: text('description'),

    price: commonFieldDefs.priceRequired('price'),
    compareAtPrice: commonFieldDefs.priceOptional('compare_at_price'),

    isAvailable: boolean('is_available').notNull().default(true),
    isFeatured: boolean('is_featured').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),

    isTaxable: boolean('is_taxable').notNull().default(true),
    taxClassId: varchar('tax_class_id').references(() => taxClassesTable.id, {
      onDelete: 'set null'
    }),

    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    index().on(table.categoryId),
    index().on(table.restaurantId, table.status)
  ]
)

export const menuItemImagesTable = pgTable(
  'menu_item_images',
  {
    id: commonFieldDefs.id('menu_item_image'),
    menuItemId: varchar('menu_item_id')
      .notNull()
      .references(() => menuItemsTable.id, { onDelete: 'cascade' }),
    url: varchar('url').notNull(),
    altText: varchar('alt_text'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.menuItemId)]
)

export const menuItemAddOnGroupsTable = pgTable(
  'menu_item_add_on_groups',
  {
    id: commonFieldDefs.id('menu_item_add_on_group'),
    menuItemId: varchar('menu_item_id')
      .notNull()
      .references(() => menuItemsTable.id, { onDelete: 'cascade' }),
    name: varchar('name').notNull(),
    isRequired: boolean('is_required').notNull().default(false),
    minSelections: integer('min_selections').notNull().default(0),
    maxSelections: integer('max_selections'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.menuItemId)]
)

export const menuItemAddOnsTable = pgTable(
  'menu_item_add_ons',
  {
    id: commonFieldDefs.id('menu_item_add_on'),
    groupId: varchar('group_id')
      .notNull()
      .references(() => menuItemAddOnGroupsTable.id, { onDelete: 'cascade' }),
    name: varchar('name').notNull(),
    price: commonFieldDefs.priceRequired('price'),
    isAvailable: boolean('is_available').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.groupId)]
)

export const guestSessionsTable = pgTable('guest_sessions', {
  id: commonFieldDefs.id('guest_session'),
  email: varchar('email'),
  phone: varchar('phone', { length: 20 }),
  name: varchar('name').notNull(),
  ...commonFieldDefs.dates
})

export const restaurantTableSessionsTable = pgTable(
  'restaurant_table_sessions',
  {
    id: commonFieldDefs.id('restaurant_table_session'),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    tableId: varchar('table_id')
      .notNull()
      .references(() => restaurantTablesTable.id, { onDelete: 'cascade' }),
    guestSessionId: varchar('guest_session_id').references(
      () => guestSessionsTable.id,
      {
        onDelete: 'set null'
      }
    ),
    customerName: varchar('customer_name').notNull(),
    customerEmail: varchar('customer_email'),
    customerPhone: varchar('customer_phone', { length: 20 }),
    startedAt: commonFieldDefs.date('started_at').notNull().defaultNow(),
    endedAt: commonFieldDefs.date('ended_at'),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    index().on(table.tableId),
    index().on(table.guestSessionId),
    index().on(table.restaurantId, table.tableId, table.endedAt),
    uniqueIndex('restaurant_table_sessions_one_active_per_table_idx')
      .on(table.restaurantId, table.tableId)
      .where(sql`${table.endedAt} IS NULL`)
  ]
)

export const cartsTable = pgTable('carts', {
  id: commonFieldDefs.id('cart'),
  restaurantId: varchar('restaurant_id')
    .notNull()
    .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
  tableId: varchar('table_id').references(() => restaurantTablesTable.id, {
    onDelete: 'set null'
  }),
  guestSessionId: varchar('guest_session_id').references(
    () => guestSessionsTable.id,
    {
      onDelete: 'set null'
    }
  ),
  ...commonFieldDefs.dates
})

export const cartItemsTable = pgTable(
  'cart_items',
  {
    id: commonFieldDefs.id('cart_item'),
    cartId: varchar('cart_id')
      .notNull()
      .references(() => cartsTable.id, { onDelete: 'cascade' }),
    menuItemId: varchar('menu_item_id')
      .notNull()
      .references(() => menuItemsTable.id, { onDelete: 'cascade' }),
    quantity: integer('quantity').notNull(),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.cartId)]
)

export const cartItemAddOnsTable = pgTable(
  'cart_item_add_ons',
  {
    id: commonFieldDefs.id('cart_item_add_on'),
    cartItemId: varchar('cart_item_id')
      .notNull()
      .references(() => cartItemsTable.id, { onDelete: 'cascade' }),
    addOnId: varchar('add_on_id')
      .notNull()
      .references(() => menuItemAddOnsTable.id, { onDelete: 'cascade' }),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.cartItemId)]
)

export const salesOrderCounterTable = pgTable(
  'sales_order_counter',
  {
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    year: integer('year').notNull(),
    counter: integer('counter').notNull().default(0)
  },
  table => [
    primaryKey({
      columns: [table.restaurantId, table.year]
    })
  ]
)

export const checkoutsTable = pgTable(
  'checkouts',
  {
    id: commonFieldDefs.id('checkout'),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    tableId: varchar('table_id').references(() => restaurantTablesTable.id, {
      onDelete: 'set null'
    }),
    paymentGatewayId: varchar('payment_gateway_id')
      .notNull()
      .references(() => paymentGatewaysTable.id),

    gatewayOrderId: varchar('gateway_order_id').notNull().unique(),
    gatewayPaymentId: varchar('gateway_payment_id'),
    gatewayAmount: integer('gateway_amount').notNull(),

    customerName: varchar('customer_name').notNull(),
    customerEmail: varchar('customer_email'),
    customerPhone: varchar('customer_phone', { length: 20 }),
    customerNotes: text('customer_notes'),

    itemSubtotal: commonFieldDefs.priceRequired('item_subtotal'),
    itemTotalDiscount: commonFieldDefs.priceRequired('item_total_discount'),
    itemTotalTax: commonFieldDefs.priceRequired('item_total_tax'),

    subTotal: commonFieldDefs.priceRequired('sub_total'),
    totalDiscount: commonFieldDefs.priceRequired('total_discount'),
    totalTax: commonFieldDefs.priceRequired('total_tax'),
    total: commonFieldDefs.priceRequired('total'),

    taxNumber: varchar('tax_number'),

    isSuccess: boolean('is_success').notNull().default(false),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    index().on(table.tableId),
    index().on(table.paymentGatewayId)
  ]
)

export const checkoutItemsTable = pgTable(
  'checkout_items',
  {
    id: commonFieldDefs.id('checkout_item'),
    checkoutId: varchar('checkout_id')
      .notNull()
      .references(() => checkoutsTable.id, { onDelete: 'cascade' }),
    menuItemId: varchar('menu_item_id')
      .notNull()
      .references(() => menuItemsTable.id),

    itemName: varchar('item_name').notNull(),
    quantity: integer('quantity').notNull(),
    unitPrice: commonFieldDefs.priceRequired('unit_price'),
    isTaxable: boolean('is_taxable').notNull().default(false),
    taxClassId: varchar('tax_class_id').references(() => taxClassesTable.id),
    taxCalculationType: taxCalculationTypeEnum(
      'tax_calculation_type'
    ).notNull(),

    subtotal: commonFieldDefs.priceRequired('subtotal'),
    totalDiscount: commonFieldDefs.priceRequired('total_discount'),
    totalTax: commonFieldDefs.priceRequired('total_tax'),
    total: commonFieldDefs.priceRequired('total'),

    ...commonFieldDefs.dates
  },
  table => [index().on(table.checkoutId)]
)

export const checkoutItemAddOnsTable = pgTable(
  'checkout_item_add_ons',
  {
    id: commonFieldDefs.id('checkout_item_add_on'),
    checkoutItemId: varchar('checkout_item_id')
      .notNull()
      .references(() => checkoutItemsTable.id, { onDelete: 'cascade' }),
    addOnId: varchar('add_on_id').references(() => menuItemAddOnsTable.id, {
      onDelete: 'set null'
    }),
    addOnName: varchar('add_on_name').notNull(),
    unitPrice: commonFieldDefs.priceRequired('unit_price'),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.checkoutItemId)]
)

export const checkoutItemDiscountsTable = pgTable(
  'checkout_item_discounts',
  {
    id: commonFieldDefs.id('checkout_item_discount'),
    checkoutItemId: varchar('checkout_item_id')
      .notNull()
      .references(() => checkoutItemsTable.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull(),
    name: varchar('name').notNull(),
    type: discountTypeEnum('type').notNull(),
    value: commonFieldDefs.priceRequired('value'),
    apply: discountApplyEnum('apply').notNull(),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.checkoutItemId)]
)

export const checkoutItemTaxRatesTable = pgTable(
  'checkout_item_tax_rates',
  {
    id: commonFieldDefs.id('checkout_item_tax_rate'),
    checkoutItemId: varchar('checkout_item_id')
      .notNull()
      .references(() => checkoutItemsTable.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull(),
    name: varchar('name').notNull(),
    rate: commonFieldDefs.priceRequired('rate'),
    exemptionType: taxExemptionTypeEnum('exemption_type').notNull(),
    exemptionValue: commonFieldDefs.priceRequired('exemption_value'),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.checkoutItemId)]
)

export const salesOrdersTable = pgTable(
  'sales_orders',
  {
    id: commonFieldDefs.id('sales_order'),
    orderNumber: varchar('order_number')
      .notNull()
      .$defaultFn(() => ''),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    tableId: varchar('table_id').references(() => restaurantTablesTable.id, {
      onDelete: 'set null'
    }),
    sessionId: varchar('session_id').references(
      () => restaurantTableSessionsTable.id,
      {
        onDelete: 'set null'
      }
    ),
    cartId: varchar('cart_id').references(() => cartsTable.id, {
      onDelete: 'set null'
    }),
    guestSessionId: varchar('guest_session_id').references(
      () => guestSessionsTable.id,
      {
        onDelete: 'set null'
      }
    ),
    checkoutId: varchar('checkout_id').references(() => checkoutsTable.id),
    status: salesOrderStatusEnum('status').default('pending').notNull(),

    customerName: varchar('customer_name').notNull(),
    customerEmail: varchar('customer_email'),
    customerPhone: varchar('customer_phone', { length: 20 }),
    customerNotes: text('customer_notes'),

    itemSubtotal: commonFieldDefs.priceRequired('item_subtotal'),
    itemTotalDiscount: commonFieldDefs.priceRequired('item_total_discount'),
    itemTotalTax: commonFieldDefs.priceRequired('item_total_tax'),

    subTotal: commonFieldDefs.priceRequired('sub_total'),
    totalDiscount: commonFieldDefs.priceRequired('total_discount'),
    totalTax: commonFieldDefs.priceRequired('total_tax'),
    total: commonFieldDefs.priceRequired('total'),

    taxNumber: varchar('tax_number'),

    ...commonFieldDefs.dates
  },
  table => [
    unique().on(table.restaurantId, table.orderNumber),
    index().on(table.restaurantId),
    index().on(table.restaurantId, table.createdAt),
    index().on(table.restaurantId, table.status),
    index().on(table.sessionId),
    index().on(table.guestSessionId),
    index().on(table.tableId),
    index().on(table.cartId),
    index().on(table.checkoutId)
  ]
)

export const salesOrderItemsTable = pgTable(
  'sales_order_items',
  {
    id: commonFieldDefs.id('sales_order_item'),
    salesOrderId: varchar('sales_order_id')
      .notNull()
      .references(() => salesOrdersTable.id, { onDelete: 'cascade' }),
    menuItemId: varchar('menu_item_id')
      .notNull()
      .references(() => menuItemsTable.id),

    itemName: varchar('item_name').notNull(),
    quantity: integer('quantity').notNull(),
    unitPrice: commonFieldDefs.priceRequired('unit_price'),
    isTaxable: boolean('is_taxable').notNull().default(false),
    taxClassId: varchar('tax_class_id').references(() => taxClassesTable.id),
    taxCalculationType: taxCalculationTypeEnum(
      'tax_calculation_type'
    ).notNull(),

    subtotal: commonFieldDefs.priceRequired('subtotal'),
    totalDiscount: commonFieldDefs.priceRequired('total_discount'),
    totalTax: commonFieldDefs.priceRequired('total_tax'),
    total: commonFieldDefs.priceRequired('total'),

    ...commonFieldDefs.dates
  },
  table => [index().on(table.salesOrderId)]
)

export const salesOrderItemAddOnsTable = pgTable(
  'sales_order_item_add_ons',
  {
    id: commonFieldDefs.id('sales_order_item_add_on'),
    salesOrderItemId: varchar('sales_order_item_id')
      .notNull()
      .references(() => salesOrderItemsTable.id, { onDelete: 'cascade' }),
    addOnId: varchar('add_on_id').references(() => menuItemAddOnsTable.id, {
      onDelete: 'set null'
    }),
    addOnName: varchar('add_on_name').notNull(),
    unitPrice: commonFieldDefs.priceRequired('unit_price'),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.salesOrderItemId)]
)

export const salesOrderItemDiscountsTable = pgTable(
  'sales_order_item_discounts',
  {
    id: commonFieldDefs.id('sales_order_item_discount'),
    salesOrderItemId: varchar('sales_order_item_id')
      .notNull()
      .references(() => salesOrderItemsTable.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull(),
    name: varchar('name').notNull(),
    type: discountTypeEnum('type').notNull(),
    value: commonFieldDefs.priceRequired('value'),
    apply: discountApplyEnum('apply').notNull(),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.salesOrderItemId)]
)

export const salesOrderItemTaxRatesTable = pgTable(
  'sales_order_item_tax_rates',
  {
    id: commonFieldDefs.id('sales_order_item_tax_rate'),
    salesOrderItemId: varchar('sales_order_item_id')
      .notNull()
      .references(() => salesOrderItemsTable.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull(),
    name: varchar('name').notNull(),
    rate: commonFieldDefs.priceRequired('rate'),
    exemptionType: taxExemptionTypeEnum('exemption_type').notNull(),
    exemptionValue: commonFieldDefs.priceRequired('exemption_value'),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.salesOrderItemId)]
)

export const invoiceCounterTable = pgTable('invoice_counter', {
  restaurantId: varchar('restaurant_id')
    .primaryKey()
    .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
  counter: integer('counter').notNull().default(0)
})

export const invoicesTable = pgTable(
  'invoices',
  {
    id: commonFieldDefs.id('invoice'),
    invoiceNumber: varchar('invoice_number')
      .notNull()
      .$defaultFn(() => ''),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    tableId: varchar('table_id').references(() => restaurantTablesTable.id, {
      onDelete: 'set null'
    }),
    salesOrderId: varchar('sales_order_id')
      .notNull()
      .references(() => salesOrdersTable.id, { onDelete: 'cascade' }),

    customerName: varchar('customer_name').notNull(),
    customerEmail: varchar('customer_email'),
    customerPhone: varchar('customer_phone', { length: 20 }),
    customerNotes: text('customer_notes'),

    itemSubtotal: commonFieldDefs.priceRequired('item_subtotal'),
    itemTotalDiscount: commonFieldDefs.priceRequired('item_total_discount'),
    itemTotalTax: commonFieldDefs.priceRequired('item_total_tax'),

    subTotal: commonFieldDefs.priceRequired('sub_total'),
    totalDiscount: commonFieldDefs.priceRequired('total_discount'),
    totalTax: commonFieldDefs.priceRequired('total_tax'),
    total: commonFieldDefs.priceRequired('total'),

    taxNumber: varchar('tax_number'),

    ...commonFieldDefs.dates
  },
  table => [
    unique().on(table.restaurantId, table.invoiceNumber),
    index().on(table.restaurantId),
    index().on(table.tableId),
    index().on(table.salesOrderId)
  ]
)

export const invoiceItemsTable = pgTable(
  'invoice_items',
  {
    id: commonFieldDefs.id('invoice_item'),
    salesOrderItemId: varchar('sales_order_item_id')
      .notNull()
      .references(() => salesOrderItemsTable.id, { onDelete: 'cascade' }),
    invoiceId: varchar('invoice_id')
      .notNull()
      .references(() => invoicesTable.id, { onDelete: 'cascade' }),
    menuItemId: varchar('menu_item_id')
      .notNull()
      .references(() => menuItemsTable.id),

    itemName: varchar('item_name').notNull(),
    quantity: integer('quantity').notNull(),
    unitPrice: commonFieldDefs.priceRequired('unit_price'),
    isTaxable: boolean('is_taxable').notNull().default(false),
    taxClassId: varchar('tax_class_id').references(() => taxClassesTable.id),
    taxCalculationType: taxCalculationTypeEnum(
      'tax_calculation_type'
    ).notNull(),

    subtotal: commonFieldDefs.priceRequired('subtotal'),
    totalDiscount: commonFieldDefs.priceRequired('total_discount'),
    totalTax: commonFieldDefs.priceRequired('total_tax'),
    total: commonFieldDefs.priceRequired('total'),

    ...commonFieldDefs.dates
  },
  table => [index().on(table.invoiceId), index().on(table.salesOrderItemId)]
)

export const invoiceItemAddOnsTable = pgTable(
  'invoice_item_add_ons',
  {
    id: commonFieldDefs.id('invoice_item_add_on'),
    invoiceItemId: varchar('invoice_item_id')
      .notNull()
      .references(() => invoiceItemsTable.id, { onDelete: 'cascade' }),
    addOnId: varchar('add_on_id').references(() => menuItemAddOnsTable.id, {
      onDelete: 'set null'
    }),
    addOnName: varchar('add_on_name').notNull(),
    unitPrice: commonFieldDefs.priceRequired('unit_price'),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.invoiceItemId)]
)

export const invoiceItemDiscountsTable = pgTable(
  'invoice_item_discounts',
  {
    id: commonFieldDefs.id('invoice_item_discount'),
    invoiceItemId: varchar('invoice_item_id')
      .notNull()
      .references(() => invoiceItemsTable.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull(),
    name: varchar('name').notNull(),
    type: discountTypeEnum('type').notNull(),
    value: commonFieldDefs.priceRequired('value'),
    apply: discountApplyEnum('apply').notNull(),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.invoiceItemId)]
)

export const invoiceItemTaxRatesTable = pgTable(
  'invoice_item_tax_rates',
  {
    id: commonFieldDefs.id('invoice_item_tax_rate'),
    invoiceItemId: varchar('invoice_item_id')
      .notNull()
      .references(() => invoiceItemsTable.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull(),
    name: varchar('name').notNull(),
    rate: commonFieldDefs.priceRequired('rate'),
    exemptionType: taxExemptionTypeEnum('exemption_type').notNull(),
    exemptionValue: commonFieldDefs.priceRequired('exemption_value'),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.invoiceItemId)]
)

export const paymentCounterTable = pgTable('payment_counter', {
  restaurantId: varchar('restaurant_id')
    .primaryKey()
    .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
  counter: integer('counter').notNull().default(0)
})

export const paymentsTable = pgTable(
  'payments',
  {
    id: commonFieldDefs.id('payment'),
    paymentNumber: varchar('payment_number')
      .notNull()
      .$defaultFn(() => ''),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    checkoutId: varchar('checkout_id').references(() => checkoutsTable.id),
    invoiceId: varchar('invoice_id')
      .notNull()
      .references(() => invoicesTable.id),
    amount: commonFieldDefs.priceRequired('amount'),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    index().on(table.checkoutId),
    index().on(table.invoiceId)
  ]
)

export const orderReviewsTable = pgTable(
  'order_reviews',
  {
    id: commonFieldDefs.id('order_review'),
    salesOrderId: varchar('sales_order_id')
      .notNull()
      .references(() => salesOrdersTable.id, { onDelete: 'cascade' }),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    guestSessionId: varchar('guest_session_id').references(
      () => guestSessionsTable.id,
      { onDelete: 'set null' }
    ),
    rating: integer('rating').notNull(),
    comment: text('comment'),
    ...commonFieldDefs.dates
  },
  table => [
    uniqueIndex('order_reviews_sales_order_id_unique_idx').on(
      table.salesOrderId
    ),
    index().on(table.restaurantId, table.createdAt),
    index().on(table.restaurantId, table.rating)
  ]
)

export const supportTicketCounterTable = pgTable('support_ticket_counter', {
  id: integer('id').primaryKey().default(1),
  counter: integer('counter').notNull().default(0)
})

export const supportTicketsTable = pgTable(
  'support_tickets',
  {
    id: commonFieldDefs.id('support_ticket'),
    ticketNumber: varchar('ticket_number')
      .notNull()
      .unique()
      .default(sql`get_next_support_ticket_number()`),
    userId: varchar('user_id').references(() => usersTable.id),
    subject: varchar('subject').notNull(),

    status: supportTicketStatusEnum('status').notNull().default('open'),
    priority: supportTicketPriorityEnum('priority'),

    salesOrderId: varchar('sales_order_id').references(
      () => salesOrdersTable.id
    ),

    resolvedAt: commonFieldDefs.date('resolved_at'),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.userId),
    index().on(table.status),
    index().on(table.priority)
  ]
)

export const supportTicketMessagesTable = pgTable(
  'support_ticket_messages',
  {
    id: commonFieldDefs.id('support_ticket_message'),
    ticketId: varchar('ticket_id')
      .notNull()
      .references(() => supportTicketsTable.id, { onDelete: 'cascade' }),
    userId: varchar('user_id').references(() => usersTable.id, {
      onDelete: 'set null'
    }),
    message: text('message').notNull(),
    isAdmin: boolean('is_admin').notNull().default(false),

    ...commonFieldDefs.dates
  },
  table => [index().on(table.ticketId), index().on(table.userId)]
)

export const feedbacksTable = pgTable('feedbacks', {
  id: commonFieldDefs.id('feedback'),
  userId: varchar('user_id')
    .notNull()
    .references(() => usersTable.id, {
      onDelete: 'cascade'
    }),
  restaurantId: varchar('restaurant_id')
    .notNull()
    .references(() => restaurantsTable.id, {
      onDelete: 'cascade'
    }),
  rating: integer('rating').notNull(),
  comment: text('comment'),
  ...commonFieldDefs.dates
})

export const contactLeadsTable = pgTable('contact_leads', {
  id: commonFieldDefs.id('contact_lead'),
  name: varchar('name').notNull(),
  email: varchar('email').notNull(),
  phone: varchar('phone'),
  subject: varchar('subject').notNull(),
  message: text('message').notNull(),
  ...commonFieldDefs.dates
})

export const fileUploadsTable = pgTable(
  'file_uploads',
  {
    id: commonFieldDefs.id('file_upload'),
    // Object path e.g. uploads/restaurants/restaurantId/filename.jpg
    key: text('key').notNull().unique(),
    originalName: varchar('original_name').notNull(),
    mimeType: varchar('mime_type').notNull(),
    // In Bytes
    size: integer('size').notNull(),
    isTemp: boolean('is_temp').notNull().default(true),
    uploadedBy: varchar('uploaded_by')
      .notNull()
      .references(() => usersTable.id),
    // Nullable: scopes upload to a restaurant for cleanup purposes
    restaurantId: varchar('restaurant_id').references(
      () => restaurantsTable.id
    ),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.uploadedBy),
    index().on(table.restaurantId),
    index().on(table.isTemp, table.createdAt)
  ]
)
