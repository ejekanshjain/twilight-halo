/**
 * @fileoverview Drizzle ORM table definitions for the application database.
 *
 * All Postgres enums live in `./enums.ts` and reusable column helpers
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
import { TABLE_CODE_LENGTH } from '~/lib/constants'
import { generateTableCode } from '~/lib/table-code'
import type { RestaurantTheme } from '~/lib/theme'
import {
  atLeastCheck,
  commonFieldDefs,
  nonNegativeCheck,
  taxClassMatchesTaxableCheck
} from './common'
import {
  billingCycleEnum,
  chargeTypeEnum,
  discountApplyEnum,
  discountTypeEnum,
  guestFieldModeEnum,
  invoiceRefundStatusEnum,
  invoiceSettlementStatusEnum,
  invoiceStatusEnum,
  menuItemStatusEnum,
  menuItemTypeEnum,
  paymentMethodEnum,
  paymentStatusEnum,
  restaurantInvitationStatusEnum,
  restaurantUserRoleEnum,
  roundingModeEnum,
  salesOrderSourceEnum,
  salesOrderStatusEnum,
  supportTicketPriorityEnum,
  supportTicketStatusEnum,
  taxCalculationTypeEnum,
  taxExemptionTypeEnum,
  taxRoundingEnum
} from './enums'

export * from './enums'

export const usersTable = pgTable(
  'users',
  {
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
    ...commonFieldDefs.dates
  },
  table => [index().on(table.createdAt), index().on(table.role)]
)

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

export const jwksTable = pgTable('jwks', {
  id: commonFieldDefs.id('jwks'),
  publicKey: text('public_key').notNull(),
  privateKey: text('private_key').notNull(),
  alg: text('alg'),
  crv: text('crv'),
  createdAt: commonFieldDefs.date('created_at').notNull(),
  expiresAt: commonFieldDefs.date('expires_at')
})

export const oauthClientsTable = pgTable(
  'oauth_clients',
  {
    id: commonFieldDefs.id('oauthClient'),
    clientId: text('client_id').notNull().unique(),
    clientSecret: text('client_secret'),
    clientDiscoveryId: text('client_discovery_id'),
    disabled: boolean('disabled').default(false),
    skipConsent: boolean('skip_consent'),
    enableEndSession: boolean('enable_end_session'),
    subjectType: text('subject_type'),
    scopes: text('scopes').array(),
    clientCredentialsScopes: text('client_credentials_scopes').array(),
    userId: text('user_id').references(() => usersTable.id, {
      onDelete: 'cascade'
    }),
    name: text('name'),
    uri: text('uri'),
    icon: text('icon'),
    contacts: text('contacts').array(),
    tos: text('tos'),
    policy: text('policy'),
    softwareId: text('software_id'),
    softwareVersion: text('software_version'),
    softwareStatement: text('software_statement'),
    redirectUris: text('redirect_uris').array().notNull(),
    postLogoutRedirectUris: text('post_logout_redirect_uris').array(),
    backchannelLogoutUri: text('backchannel_logout_uri'),
    backchannelLogoutSessionRequired: boolean(
      'backchannel_logout_session_required'
    ),
    tokenEndpointAuthMethod: text('token_endpoint_auth_method'),
    applicationType: text('application_type'),
    jwks: text('jwks'),
    jwksUri: text('jwks_uri'),
    grantTypes: text('grant_types').array(),
    responseTypes: text('response_types').array(),
    requirePKCE: boolean('require_pkce'),
    dpopBoundAccessTokens: boolean('dpop_bound_access_tokens').default(false),
    referenceId: text('reference_id'),
    metadata: jsonb('metadata'),
    createdAt: commonFieldDefs.date('created_at'),
    updatedAt: commonFieldDefs.date('updated_at')
  },
  table => [index().on(table.userId)]
)

export const oauthResourcesTable = pgTable('oauth_resources', {
  id: commonFieldDefs.id('oauthResource'),
  identifier: text('identifier').notNull().unique(),
  name: text('name').notNull(),
  accessTokenTtl: integer('access_token_ttl'),
  refreshTokenTtl: integer('refresh_token_ttl'),
  signingAlgorithm: text('signing_algorithm'),
  signingKeyId: text('signing_key_id'),
  allowedScopes: text('allowed_scopes').array(),
  customClaims: jsonb('custom_claims'),
  dpopBoundAccessTokensRequired: boolean(
    'dpop_bound_access_tokens_required'
  ).default(false),
  disabled: boolean('disabled').default(false),
  policyVersion: integer('policy_version').default(1),
  metadata: jsonb('metadata'),
  createdAt: commonFieldDefs.date('created_at'),
  updatedAt: commonFieldDefs.date('updated_at')
})

export const oauthClientResourcesTable = pgTable(
  'oauth_client_resources',
  {
    id: commonFieldDefs.id('oauthClientResource'),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClientsTable.clientId, { onDelete: 'cascade' }),
    resourceId: text('resource_id')
      .notNull()
      .references(() => oauthResourcesTable.identifier, {
        onDelete: 'cascade'
      }),
    metadata: jsonb('metadata'),
    createdAt: commonFieldDefs.date('created_at')
  },
  table => [
    uniqueIndex().on(table.clientId, table.resourceId),
    index().on(table.resourceId)
  ]
)

export const oauthRefreshTokensTable = pgTable(
  'oauth_refresh_tokens',
  {
    id: commonFieldDefs.id('oauthRefreshToken'),
    token: text('token').notNull().unique(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClientsTable.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => sessionsTable.id, {
      onDelete: 'set null'
    }),
    userId: text('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    scopes: text('scopes').array().notNull(),
    expiresAt: commonFieldDefs.date('expires_at').notNull(),
    createdAt: commonFieldDefs.date('created_at').notNull(),
    revoked: commonFieldDefs.date('revoked'),
    rotatedAt: commonFieldDefs.date('rotated_at'),
    rotationReplayResponse: text('rotation_replay_response'),
    rotationReplayExpiresAt: commonFieldDefs.date('rotation_replay_expires_at'),
    authTime: commonFieldDefs.date('auth_time'),
    confirmation: jsonb('confirmation')
  },
  table => [
    index().on(table.clientId),
    index().on(table.sessionId),
    index().on(table.userId),
    index().on(table.authorizationCodeId)
  ]
)

export const oauthAccessTokensTable = pgTable(
  'oauth_access_tokens',
  {
    id: commonFieldDefs.id('oauthAccessToken'),
    token: text('token').notNull().unique(),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClientsTable.clientId, { onDelete: 'cascade' }),
    sessionId: text('session_id').references(() => sessionsTable.id, {
      onDelete: 'set null'
    }),
    userId: text('user_id').references(() => usersTable.id, {
      onDelete: 'cascade'
    }),
    referenceId: text('reference_id'),
    authorizationCodeId: text('authorization_code_id'),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    refreshId: text('refresh_id').references(() => oauthRefreshTokensTable.id, {
      onDelete: 'cascade'
    }),
    scopes: text('scopes').array().notNull(),
    expiresAt: commonFieldDefs.date('expires_at').notNull(),
    createdAt: commonFieldDefs.date('created_at').notNull(),
    revoked: commonFieldDefs.date('revoked'),
    confirmation: jsonb('confirmation')
  },
  table => [
    index().on(table.clientId),
    index().on(table.sessionId),
    index().on(table.userId),
    index().on(table.authorizationCodeId),
    index().on(table.refreshId)
  ]
)

export const oauthConsentsTable = pgTable(
  'oauth_consents',
  {
    id: commonFieldDefs.id('oauthConsent'),
    clientId: text('client_id')
      .notNull()
      .references(() => oauthClientsTable.clientId, { onDelete: 'cascade' }),
    userId: text('user_id').references(() => usersTable.id, {
      onDelete: 'cascade'
    }),
    referenceId: text('reference_id'),
    resources: text('resources').array(),
    requestedUserInfoClaims: text('requested_user_info_claims').array(),
    scopes: text('scopes').array().notNull(),
    createdAt: commonFieldDefs.date('created_at').notNull(),
    updatedAt: commonFieldDefs.date('updated_at').notNull()
  },
  table => [index().on(table.clientId), index().on(table.userId)]
)

export const oauthClientAssertionsTable = pgTable('oauth_client_assertions', {
  id: varchar('id').primaryKey(),
  expiresAt: commonFieldDefs.date('expires_at').notNull()
})

export const userTrialCountsTable = pgTable(
  'user_trial_counts',
  {
    id: commonFieldDefs.id('user_trial_count'),
    userId: varchar('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    trialCount: integer('trial_count').notNull().default(0),
    ...commonFieldDefs.dates
  },
  table => [
    uniqueIndex('user_trial_counts_user_id_key').on(table.userId),
    nonNegativeCheck('user_trial_counts_trial_count_non_negative', [
      table.trialCount
    ])
  ]
)

export const userMenuImportCountsTable = pgTable(
  'user_menu_import_counts',
  {
    id: commonFieldDefs.id('user_menu_import_count'),
    userId: varchar('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    importCount: integer('import_count').notNull().default(0),
    windowStartedAt: commonFieldDefs
      .date('window_started_at')
      .notNull()
      .defaultNow(),
    ...commonFieldDefs.dates
  },
  table => [
    uniqueIndex('user_menu_import_counts_user_id_key').on(table.userId),
    nonNegativeCheck('user_menu_import_counts_import_count_non_negative', [
      table.importCount
    ])
  ]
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

    maxTables: integer('max_tables').notNull().default(20),
    maxMenuItems: integer('max_menu_items').notNull().default(50),
    maxStaffUsers: integer('max_staff_users').notNull().default(5),
    maxOrdersPerMonth: integer('max_orders_per_month').notNull().default(0),
    maxStorageMb: integer('max_storage_mb').notNull().default(100),

    enableTheme: boolean('enable_theme').notNull().default(false),
    enableOrdering: boolean('enable_ordering').notNull().default(false),
    enableInvoicing: boolean('enable_invoicing').notNull().default(false),
    enablePayments: boolean('enable_payments').notNull().default(false),
    enableAiTools: boolean('enable_ai_tools').notNull().default(false),
    ...commonFieldDefs.dates
  },
  table => [
    uniqueIndex('plans_single_trial_plan_idx')
      .on(table.trial)
      .where(sql`${table.trial} = true`),
    // -1 is the "unlimited" sentinel the quota assertions in plan-limits.ts
    // check for, so these floor at -1 rather than 0.
    atLeastCheck(
      'plans_limits_at_least_unlimited',
      [
        table.maxTables,
        table.maxMenuItems,
        table.maxStaffUsers,
        table.maxOrdersPerMonth,
        table.maxStorageMb
      ],
      -1
    )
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
    /** Plan price at the currency scale, for the pricing page. */
    displayAmount: commonFieldDefs.priceRequired('display_amount'),
    effectiveFrom: commonFieldDefs.date('effective_from').notNull(),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.planId),
    index().on(table.effectiveFrom),
    unique('plan_prices_plan_currency_cycle_effective_from_key').on(
      table.planId,
      table.currencyCode,
      table.cycle,
      table.effectiveFrom
    ),
    nonNegativeCheck('plan_prices_amounts_non_negative', [table.displayAmount])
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
    /** Empty for countries without postal codes (see `~/lib/country`). */
    postalCode: varchar('postal_code', { length: 20 }).notNull(),
    /** ISO 3166-1 alpha-2 code from the country registry. */
    country: varchar('country', { length: 2 }).notNull(),

    /** Derived from the country at creation; immutable. */
    currencyCode: varchar('currency_code', { length: 3 }).notNull(),
    timezone: varchar('timezone').notNull(),

    /**
     * Tax rounding policy and mode, defaulted from the country registry and
     * snapshotted onto every order and invoice this restaurant creates.
     */
    taxRounding: taxRoundingEnum('tax_rounding').notNull().default('line'),
    roundingMode: roundingModeEnum('rounding_mode')
      .notNull()
      .default('half_up'),

    enableOrdering: boolean('enable_ordering').notNull().default(false),
    enablePayment: boolean('enable_payment').notNull().default(false),

    guestPhoneMode: guestFieldModeEnum('guest_phone_mode')
      .notNull()
      .default('required'),
    guestEmailMode: guestFieldModeEnum('guest_email_mode')
      .notNull()
      .default('optional'),

    // India tax ids
    gstin: varchar('gstin'),
    pan: varchar('pan'),
    /** VAT number, TRN, or registration number for countries that use one. */
    taxNumber: varchar('tax_number', { length: 50 }),

    ownerId: varchar('owner_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'restrict' }),

    billingEmail: varchar('billing_email'),

    logoUrl: text('logo_url'),
    theme: jsonb('theme').$type<RestaurantTheme>(),

    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.ownerId),
    check(
      'restaurants_guest_contact_required',
      sql`${table.guestPhoneMode} = 'required' OR ${table.guestEmailMode} = 'required'`
    )
  ]
)

export const restaurantThemeGenerationCountsTable = pgTable(
  'restaurant_theme_generation_counts',
  {
    id: commonFieldDefs.id('restaurant_theme_generation_count'),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    generationCount: integer('generation_count').notNull().default(0),
    windowStartedAt: commonFieldDefs
      .date('window_started_at')
      .notNull()
      .defaultNow(),
    ...commonFieldDefs.dates
  },
  table => [
    uniqueIndex('restaurant_theme_generation_counts_restaurant_id_key').on(
      table.restaurantId
    ),
    nonNegativeCheck(
      'restaurant_theme_generation_counts_generation_count_non_negative',
      [table.generationCount]
    )
  ]
)

export const subscriptionsTable = pgTable(
  'subscriptions',
  {
    id: commonFieldDefs.id('subscription'),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    planId: varchar('plan_id')
      .notNull()
      .references(() => plansTable.id, { onDelete: 'restrict' }),
    startedAt: commonFieldDefs.date('started_at'),
    endsAt: commonFieldDefs.date('ends_at'),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    index().on(table.restaurantId, table.endsAt),
    index().on(table.planId),
    uniqueIndex('subscriptions_one_open_ended_per_restaurant_idx')
      .on(table.restaurantId)
      .where(sql`${table.endsAt} IS NULL`)
  ]
)

// export const subscriptionInvoiceCounterTable = pgTable(
//   'subscription_invoice_counter',
//   {
//     id: integer('id').primaryKey().default(1),
//     counter: integer('counter').notNull().default(0)
//   }
// )

// export const subscriptionInvoicesTable = pgTable(
//   'subscription_invoices',
//   {
//     id: commonFieldDefs.id('subscription_invoice'),
//     invoiceNumber: varchar('invoice_number')
//       .notNull()
//       .unique()
//       .default(sql`get_next_subscription_invoice_number()`),
//     subscriptionId: varchar('subscription_id')
//       .notNull()
//       .references(() => subscriptionsTable.id, { onDelete: 'cascade' }),
//     restaurantId: varchar('restaurant_id')
//       .notNull()
//       .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
//     planId: varchar('plan_id')
//       .notNull()
//       .references(() => plansTable.id),
//     ...commonFieldDefs.dates
//   },
//   table => [
//     index().on(table.planId),
//     index().on(table.restaurantId, table.createdAt)
//   ]
// )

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
    index().on(table.invitedById),
    index().on(table.acceptedById),
    uniqueIndex('restaurant_invitations_pending_email_idx')
      .on(table.restaurantId, table.email)
      .where(sql`${table.status} = 'pending'`)
  ]
)

export const restaurantInvitationSendCountsTable = pgTable(
  'restaurant_invitation_send_counts',
  {
    id: commonFieldDefs.id('restaurant_invitation_send_count'),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    inviteCount: integer('invite_count').notNull().default(0),
    resendCount: integer('resend_count').notNull().default(0),
    windowStartedAt: commonFieldDefs
      .date('window_started_at')
      .notNull()
      .defaultNow(),
    ...commonFieldDefs.dates
  },
  table => [
    uniqueIndex('restaurant_invitation_send_counts_restaurant_id_key').on(
      table.restaurantId
    ),
    nonNegativeCheck(
      'restaurant_invitation_send_counts_invite_count_non_negative',
      [table.inviteCount]
    ),
    nonNegativeCheck(
      'restaurant_invitation_send_counts_resend_count_non_negative',
      [table.resendCount]
    )
  ]
)

export const userInvitationInviteCountsTable = pgTable(
  'user_invitation_invite_counts',
  {
    id: commonFieldDefs.id('user_invitation_invite_count'),
    userId: varchar('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    inviteCount: integer('invite_count').notNull().default(0),
    windowStartedAt: commonFieldDefs
      .date('window_started_at')
      .notNull()
      .defaultNow(),
    ...commonFieldDefs.dates
  },
  table => [
    uniqueIndex('user_invitation_invite_counts_user_id_key').on(table.userId),
    nonNegativeCheck(
      'user_invitation_invite_counts_invite_count_non_negative',
      [table.inviteCount]
    )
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
    code: varchar('code', { length: TABLE_CODE_LENGTH })
      .notNull()
      .$defaultFn(generateTableCode),
    isActive: commonFieldDefs.isActive,
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    unique().on(table.restaurantId, table.code),
    check('restaurant_tables_capacity_positive', sql`${table.capacity} > 0`)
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
    isActive: commonFieldDefs.isActive,
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    uniqueIndex('tax_classes_one_default_per_restaurant_idx')
      .on(table.restaurantId)
      .where(sql`${table.isDefault} = true`)
  ]
)

export const taxRatesTable = pgTable(
  'tax_rates',
  {
    id: commonFieldDefs.id('tax_rate'),
    taxClassId: varchar('tax_class_id')
      .notNull()
      .references(() => taxClassesTable.id, { onDelete: 'cascade' }),
    name: varchar('name').notNull(),
    rate: decimal('rate', { precision: 10, scale: 4 }).notNull(),
    priority: integer('priority').notNull().default(0),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.taxClassId),
    unique().on(table.taxClassId, table.name),
    nonNegativeCheck('tax_rates_rate_non_negative', [
      table.rate,
      table.priority
    ])
  ]
)

/**
 * Charges a restaurant adds to an order on top of its items, such as a service
 * charge or a packaging fee.
 *
 * `apply` reuses `discountApplyEnum`: a percentage is taken either on the items
 * before tax or on the items after tax, which is exactly what its two values
 * already mean. A charge with no `taxClassId` carries no tax.
 *
 * Rows here are the live registry. An order snapshots the ones it applies into
 * `sales_order_charges`, so editing or deleting a charge never moves money on
 * an order that was already placed.
 */
export const restaurantChargesTable = pgTable(
  'restaurant_charges',
  {
    id: commonFieldDefs.id('restaurant_charge'),
    restaurantId: varchar('restaurant_id')
      .notNull()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    name: varchar('name').notNull(),
    description: text('description'),
    type: chargeTypeEnum('type').notNull(),
    /** A percentage such as `'10'`, or a flat amount at the currency scale. */
    value: commonFieldDefs.priceRequired('value'),
    apply: discountApplyEnum('apply').notNull().default('before_tax'),
    taxClassId: varchar('tax_class_id').references(() => taxClassesTable.id, {
      onDelete: 'restrict'
    }),
    /** Applied to every guest order placed from the QR menu. */
    autoApplyQr: boolean('auto_apply_qr').notNull().default(false),
    /** Preselected when staff place an order from a live session. */
    autoApplyStaff: boolean('auto_apply_staff').notNull().default(false),
    isActive: commonFieldDefs.isActive,
    sortOrder: integer('sort_order').notNull().default(0),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    index().on(table.taxClassId),
    // Names are unique regardless of case, so the database settles two
    // concurrent saves of "Service" and "service" that both passed the
    // action's own check.
    uniqueIndex('restaurant_charges_restaurant_name_idx').on(
      table.restaurantId,
      sql`lower(${table.name})`
    ),
    nonNegativeCheck('restaurant_charges_value_non_negative', [table.value])
  ]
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
      onDelete: 'restrict'
    }),

    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    index().on(table.categoryId),
    index().on(table.taxClassId),
    index().on(table.restaurantId, table.status),
    nonNegativeCheck('menu_items_prices_non_negative', [
      table.price,
      table.compareAtPrice
    ]),
    check(
      'menu_items_compare_at_price_gte_price',
      sql`${table.compareAtPrice} IS NULL OR ${table.compareAtPrice} >= ${table.price}`
    ),
    check(
      'menu_items_active_requires_category',
      sql`${table.status} <> 'active' OR ${table.categoryId} IS NOT NULL`
    ),
    taxClassMatchesTaxableCheck('menu_items_taxable_has_tax_class', table)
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
  table => [
    index().on(table.menuItemId),
    nonNegativeCheck('menu_item_add_on_groups_selections_non_negative', [
      table.minSelections,
      table.maxSelections
    ])
  ]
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
  table => [
    index().on(table.groupId),
    nonNegativeCheck('menu_item_add_ons_price_non_negative', [table.price])
  ]
)

export const guestSessionsTable = pgTable('guest_sessions', {
  id: commonFieldDefs.id('guest_session'),
  email: varchar('email'),
  phone: varchar('phone', { length: 20 }),
  name: varchar('name').notNull(),
  isDemo: commonFieldDefs.isDemo,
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
      .references(() => restaurantTablesTable.id, { onDelete: 'restrict' }),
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
    isDemo: commonFieldDefs.isDemo,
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

export const cartsTable = pgTable(
  'carts',
  {
    id: commonFieldDefs.id('cart'),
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
    isDemo: commonFieldDefs.isDemo,
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.restaurantId),
    index().on(table.tableId),
    index().on(table.guestSessionId)
  ]
)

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
  table => [
    index().on(table.cartId),
    index().on(table.menuItemId),
    check('cart_items_quantity_positive', sql`${table.quantity} > 0`)
  ]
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
  table => [index().on(table.cartItemId), index().on(table.addOnId)]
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
    }),
    check('sales_order_counter_year_positive', sql`${table.year} > 0`),
    nonNegativeCheck('sales_order_counter_counter_non_negative', [
      table.counter
    ])
  ]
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
    tableId: varchar('table_id')
      .notNull()
      .references(() => restaurantTablesTable.id, { onDelete: 'restrict' }),
    sessionId: varchar('session_id')
      .notNull()
      .references(() => restaurantTableSessionsTable.id, {
        onDelete: 'restrict'
      }),
    cartId: varchar('cart_id').references(() => cartsTable.id, {
      onDelete: 'set null'
    }),
    guestSessionId: varchar('guest_session_id').references(
      () => guestSessionsTable.id,
      {
        onDelete: 'set null'
      }
    ),
    status: salesOrderStatusEnum('status').default('pending').notNull(),
    source: salesOrderSourceEnum('source').default('qr').notNull(),
    cancelledAt: commonFieldDefs.date('cancelled_at'),
    cancelledByUserId: varchar('cancelled_by_user_id').references(
      () => usersTable.id,
      { onDelete: 'set null' }
    ),
    cancellationReason: text('cancellation_reason'),

    customerName: varchar('customer_name').notNull(),
    customerEmail: varchar('customer_email'),
    customerPhone: varchar('customer_phone', { length: 20 }),
    customerTaxNumber: varchar('customer_tax_number'),
    customerNotes: text('customer_notes'),

    currencyCode: varchar('currency_code', { length: 3 }).notNull(),
    /** Rounding policy and mode used to compute this order; audit snapshot. */
    taxRounding: taxRoundingEnum('tax_rounding').notNull().default('line'),
    roundingMode: roundingModeEnum('rounding_mode')
      .notNull()
      .default('half_up'),

    itemSubtotal: commonFieldDefs.priceRequired('item_subtotal'),
    itemTotalDiscount: commonFieldDefs.priceRequired('item_total_discount'),
    itemTotalTax: commonFieldDefs.priceRequired('item_total_tax'),

    /** Order-level charges: net of their own tax, and the tax on them. */
    chargeSubtotal: commonFieldDefs.priceRequired('charge_subtotal'),
    chargeTotalTax: commonFieldDefs.priceRequired('charge_total_tax'),

    subTotal: commonFieldDefs.priceRequired('sub_total'),
    totalDiscount: commonFieldDefs.priceRequired('total_discount'),
    totalTax: commonFieldDefs.priceRequired('total_tax'),
    total: commonFieldDefs.priceRequired('total'),

    isDemo: commonFieldDefs.isDemo,
    ...commonFieldDefs.dates
  },
  table => [
    unique().on(table.restaurantId, table.orderNumber),
    index().on(table.restaurantId),
    index().on(table.restaurantId, table.createdAt),
    index().on(table.restaurantId, table.status),
    index().on(table.restaurantId, table.source),
    index().on(table.sessionId),
    index().on(table.guestSessionId),
    index().on(table.tableId),
    index().on(table.cartId),
    index().on(table.cancelledByUserId),
    nonNegativeCheck('sales_orders_amounts_non_negative', [
      table.itemSubtotal,
      table.itemTotalDiscount,
      table.itemTotalTax,
      table.chargeSubtotal,
      table.chargeTotalTax,
      table.subTotal,
      table.totalDiscount,
      table.totalTax,
      table.total
    ])
  ]
)

export const salesOrderItemsTable = pgTable(
  'sales_order_items',
  {
    id: commonFieldDefs.id('sales_order_item'),
    salesOrderId: varchar('sales_order_id')
      .notNull()
      .references(() => salesOrdersTable.id, { onDelete: 'cascade' }),
    menuItemId: varchar('menu_item_id').references(() => menuItemsTable.id, {
      onDelete: 'set null'
    }),

    itemName: varchar('item_name').notNull(),
    categoryName: varchar('category_name'),
    quantity: integer('quantity').notNull(),
    unitPrice: commonFieldDefs.priceRequired('unit_price'),
    isTaxable: boolean('is_taxable').notNull().default(false),
    taxClassId: varchar('tax_class_id').references(() => taxClassesTable.id, {
      onDelete: 'restrict'
    }),
    taxCalculationType: taxCalculationTypeEnum(
      'tax_calculation_type'
    ).notNull(),

    subtotal: commonFieldDefs.priceRequired('subtotal'),
    totalDiscount: commonFieldDefs.priceRequired('total_discount'),
    totalTax: commonFieldDefs.priceRequired('total_tax'),
    total: commonFieldDefs.priceRequired('total'),

    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.salesOrderId),
    index().on(table.menuItemId),
    index().on(table.taxClassId),
    check('sales_order_items_quantity_positive', sql`${table.quantity} > 0`),
    taxClassMatchesTaxableCheck(
      'sales_order_items_taxable_has_tax_class',
      table
    ),
    nonNegativeCheck('sales_order_items_amounts_non_negative', [
      table.unitPrice,
      table.subtotal,
      table.totalDiscount,
      table.totalTax,
      table.total
    ])
  ]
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
  table => [
    index().on(table.salesOrderItemId),
    index().on(table.addOnId),
    nonNegativeCheck('sales_order_item_add_ons_unit_price_non_negative', [
      table.unitPrice
    ])
  ]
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
  table => [
    index().on(table.salesOrderItemId),
    nonNegativeCheck('sales_order_item_discounts_value_non_negative', [
      table.value
    ])
  ]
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
    rate: decimal('rate', { precision: 10, scale: 4 }).notNull(),
    exemptionType: taxExemptionTypeEnum('exemption_type').notNull(),
    exemptionValue: commonFieldDefs.priceRequired('exemption_value'),
    /** Taxable base and tax amount for this rate on this line, at scale. */
    taxable: commonFieldDefs.priceRequired('taxable'),
    amount: commonFieldDefs.priceRequired('amount'),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.salesOrderItemId),
    nonNegativeCheck('sales_order_item_tax_rates_amounts_non_negative', [
      table.rate,
      table.exemptionValue,
      table.taxable,
      table.amount
    ])
  ]
)

/**
 * One charge as an order applied it: the registry values it was built from and
 * the money it worked out to.
 *
 * Every field the calculation needs is copied here, so an order recomputes to
 * the same figures after the registry row changes or goes away. `chargeId` is
 * the link back for reporting only, and goes null when the registry row is
 * deleted.
 */
export const salesOrderChargesTable = pgTable(
  'sales_order_charges',
  {
    id: commonFieldDefs.id('sales_order_charge'),
    salesOrderId: varchar('sales_order_id')
      .notNull()
      .references(() => salesOrdersTable.id, { onDelete: 'cascade' }),
    chargeId: varchar('charge_id').references(() => restaurantChargesTable.id, {
      onDelete: 'set null'
    }),
    sortOrder: integer('sort_order').notNull(),

    name: varchar('name').notNull(),
    type: chargeTypeEnum('type').notNull(),
    value: commonFieldDefs.priceRequired('value'),
    apply: discountApplyEnum('apply').notNull(),

    isTaxable: boolean('is_taxable').notNull().default(false),
    taxClassId: varchar('tax_class_id').references(() => taxClassesTable.id, {
      onDelete: 'restrict'
    }),
    taxCalculationType: taxCalculationTypeEnum(
      'tax_calculation_type'
    ).notNull(),

    /** What the charge came to, tax included when its class is inclusive. */
    amount: commonFieldDefs.priceRequired('amount'),
    subtotal: commonFieldDefs.priceRequired('subtotal'),
    totalTax: commonFieldDefs.priceRequired('total_tax'),
    total: commonFieldDefs.priceRequired('total'),

    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.salesOrderId),
    index().on(table.chargeId),
    index().on(table.taxClassId),
    taxClassMatchesTaxableCheck(
      'sales_order_charges_taxable_has_tax_class',
      table
    ),
    nonNegativeCheck('sales_order_charges_amounts_non_negative', [
      table.value,
      table.amount,
      table.subtotal,
      table.totalTax,
      table.total
    ])
  ]
)

export const salesOrderChargeTaxRatesTable = pgTable(
  'sales_order_charge_tax_rates',
  {
    id: commonFieldDefs.id('sales_order_charge_tax_rate'),
    salesOrderChargeId: varchar('sales_order_charge_id')
      .notNull()
      .references(() => salesOrderChargesTable.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull(),
    name: varchar('name').notNull(),
    rate: decimal('rate', { precision: 10, scale: 4 }).notNull(),
    exemptionType: taxExemptionTypeEnum('exemption_type').notNull(),
    exemptionValue: commonFieldDefs.priceRequired('exemption_value'),
    /** Taxable base and tax amount for this rate on this charge, at scale. */
    taxable: commonFieldDefs.priceRequired('taxable'),
    amount: commonFieldDefs.priceRequired('amount'),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.salesOrderChargeId),
    nonNegativeCheck('sales_order_charge_tax_rates_amounts_non_negative', [
      table.rate,
      table.exemptionValue,
      table.taxable,
      table.amount
    ])
  ]
)

export const invoiceCounterTable = pgTable(
  'invoice_counter',
  {
    restaurantId: varchar('restaurant_id')
      .primaryKey()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    counter: integer('counter').notNull().default(0)
  },
  table => [
    nonNegativeCheck('invoice_counter_counter_non_negative', [table.counter])
  ]
)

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
    status: invoiceStatusEnum('status').notNull().default('issued'),
    settlementStatus: invoiceSettlementStatusEnum('settlement_status')
      .notNull()
      .default('unpaid'),
    refundStatus: invoiceRefundStatusEnum('refund_status')
      .notNull()
      .default('none'),
    sessionId: varchar('session_id').references(
      () => restaurantTableSessionsTable.id,
      {
        onDelete: 'set null'
      }
    ),
    tableId: varchar('table_id').references(() => restaurantTablesTable.id, {
      onDelete: 'restrict'
    }),
    tableName: varchar('table_name'),

    issuedAt: commonFieldDefs.date('issued_at').notNull().defaultNow(),
    issuedByUserId: varchar('issued_by_user_id').references(
      () => usersTable.id,
      { onDelete: 'set null' }
    ),
    voidedAt: commonFieldDefs.date('voided_at'),
    voidedByUserId: varchar('voided_by_user_id').references(
      () => usersTable.id,
      { onDelete: 'set null' }
    ),
    voidReason: text('void_reason'),

    customerName: varchar('customer_name').notNull(),
    customerEmail: varchar('customer_email'),
    customerPhone: varchar('customer_phone', { length: 20 }),
    customerTaxNumber: varchar('customer_tax_number'),
    customerNotes: text('customer_notes'),

    restaurantName: varchar('restaurant_name').notNull(),
    restaurantPhone: varchar('restaurant_phone', { length: 20 }),
    restaurantEmail: varchar('restaurant_email'),
    restaurantGstin: varchar('restaurant_gstin'),
    restaurantPan: varchar('restaurant_pan'),
    restaurantAddressLine1: varchar('restaurant_address_line_1').notNull(),
    restaurantAddressLine2: varchar('restaurant_address_line_2'),
    restaurantCity: varchar('restaurant_city', { length: 100 }).notNull(),
    restaurantState: varchar('restaurant_state', { length: 100 }),
    restaurantPostalCode: varchar('restaurant_postal_code', {
      length: 20
    }).notNull(),
    /** ISO country code at issue time. */
    restaurantCountry: varchar('restaurant_country', {
      length: 2
    }).notNull(),
    restaurantTaxNumber: varchar('restaurant_tax_number', { length: 50 }),

    currencyCode: varchar('currency_code', { length: 3 }).notNull(),
    /** Rounding policy and mode used to compute this invoice; audit snapshot. */
    taxRounding: taxRoundingEnum('tax_rounding').notNull().default('line'),
    roundingMode: roundingModeEnum('rounding_mode')
      .notNull()
      .default('half_up'),

    itemSubtotal: commonFieldDefs.priceRequired('item_subtotal'),
    itemTotalDiscount: commonFieldDefs.priceRequired('item_total_discount'),
    itemTotalTax: commonFieldDefs.priceRequired('item_total_tax'),

    /** Order-level charges: net of their own tax, and the tax on them. */
    chargeSubtotal: commonFieldDefs.priceRequired('charge_subtotal'),
    chargeTotalTax: commonFieldDefs.priceRequired('charge_total_tax'),

    subTotal: commonFieldDefs.priceRequired('sub_total'),
    totalDiscount: commonFieldDefs.priceRequired('total_discount'),
    totalTax: commonFieldDefs.priceRequired('total_tax'),
    total: commonFieldDefs.priceRequired('total'),
    amountPaid: commonFieldDefs.priceRequired('amount_paid'),
    amountRefunded: commonFieldDefs.priceRequired('amount_refunded'),

    isDemo: commonFieldDefs.isDemo,
    ...commonFieldDefs.dates
  },
  table => [
    unique().on(table.restaurantId, table.invoiceNumber),
    index().on(table.restaurantId),
    index().on(table.restaurantId, table.issuedAt),
    index().on(table.restaurantId, table.status, table.settlementStatus),
    index().on(table.restaurantId, table.status, table.refundStatus),
    index().on(table.sessionId),
    index().on(table.tableId),
    index().on(table.issuedByUserId),
    index().on(table.voidedByUserId),
    uniqueIndex('invoices_one_issued_session_close_idx')
      .on(table.sessionId)
      .where(
        sql`${table.sessionId} IS NOT NULL AND ${table.status} = 'issued'`
      ),
    nonNegativeCheck('invoices_amounts_non_negative', [
      table.itemSubtotal,
      table.itemTotalDiscount,
      table.itemTotalTax,
      table.chargeSubtotal,
      table.chargeTotalTax,
      table.subTotal,
      table.totalDiscount,
      table.totalTax,
      table.total,
      table.amountPaid,
      table.amountRefunded
    ])
  ]
)

export const invoiceOrdersTable = pgTable(
  'invoice_orders',
  {
    id: commonFieldDefs.id('invoice_order'),
    invoiceId: varchar('invoice_id')
      .notNull()
      .references(() => invoicesTable.id, { onDelete: 'cascade' }),
    salesOrderId: varchar('sales_order_id')
      .notNull()
      .references(() => salesOrdersTable.id, {
        onDelete: 'cascade'
      }),
    releasedAt: commonFieldDefs.date('released_at'),
    ...commonFieldDefs.dates
  },
  table => [
    unique().on(table.invoiceId, table.salesOrderId),
    uniqueIndex('invoice_orders_one_active_invoice_per_order_idx')
      .on(table.salesOrderId)
      .where(sql`${table.releasedAt} IS NULL`),
    index().on(table.invoiceId),
    index().on(table.salesOrderId)
  ]
)

export const invoiceItemsTable = pgTable(
  'invoice_items',
  {
    id: commonFieldDefs.id('invoice_item'),
    salesOrderItemId: varchar('sales_order_item_id').references(
      () => salesOrderItemsTable.id,
      { onDelete: 'set null' }
    ),
    invoiceId: varchar('invoice_id')
      .notNull()
      .references(() => invoicesTable.id, { onDelete: 'cascade' }),
    menuItemId: varchar('menu_item_id').references(() => menuItemsTable.id, {
      onDelete: 'set null'
    }),

    itemName: varchar('item_name').notNull(),
    categoryName: varchar('category_name'),
    quantity: integer('quantity').notNull(),
    unitPrice: commonFieldDefs.priceRequired('unit_price'),
    isTaxable: boolean('is_taxable').notNull().default(false),
    taxClassId: varchar('tax_class_id').references(() => taxClassesTable.id, {
      onDelete: 'restrict'
    }),
    taxCalculationType: taxCalculationTypeEnum(
      'tax_calculation_type'
    ).notNull(),

    subtotal: commonFieldDefs.priceRequired('subtotal'),
    totalDiscount: commonFieldDefs.priceRequired('total_discount'),
    totalTax: commonFieldDefs.priceRequired('total_tax'),
    total: commonFieldDefs.priceRequired('total'),

    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.invoiceId),
    index().on(table.salesOrderItemId),
    index().on(table.menuItemId),
    index().on(table.taxClassId),
    check('invoice_items_quantity_positive', sql`${table.quantity} > 0`),
    taxClassMatchesTaxableCheck('invoice_items_taxable_has_tax_class', table),
    nonNegativeCheck('invoice_items_amounts_non_negative', [
      table.unitPrice,
      table.subtotal,
      table.totalDiscount,
      table.totalTax,
      table.total
    ])
  ]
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
  table => [
    index().on(table.invoiceItemId),
    index().on(table.addOnId),
    nonNegativeCheck('invoice_item_add_ons_unit_price_non_negative', [
      table.unitPrice
    ])
  ]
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
  table => [
    index().on(table.invoiceItemId),
    nonNegativeCheck('invoice_item_discounts_value_non_negative', [table.value])
  ]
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
    rate: decimal('rate', { precision: 10, scale: 4 }).notNull(),
    exemptionType: taxExemptionTypeEnum('exemption_type').notNull(),
    exemptionValue: commonFieldDefs.priceRequired('exemption_value'),
    /** Taxable base and tax amount for this rate on this line, at scale. */
    taxable: commonFieldDefs.priceRequired('taxable'),
    amount: commonFieldDefs.priceRequired('amount'),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.invoiceItemId),
    nonNegativeCheck('invoice_item_tax_rates_amounts_non_negative', [
      table.rate,
      table.exemptionValue,
      table.taxable,
      table.amount
    ])
  ]
)

/**
 * An order's charge as the invoice prints it.
 *
 * Carries `salesOrderId` as well as the charge it came from, so the invoice
 * page can group charges under the order that raised them without walking back
 * through the snapshot.
 */
export const invoiceChargesTable = pgTable(
  'invoice_charges',
  {
    id: commonFieldDefs.id('invoice_charge'),
    invoiceId: varchar('invoice_id')
      .notNull()
      .references(() => invoicesTable.id, { onDelete: 'cascade' }),
    salesOrderChargeId: varchar('sales_order_charge_id').references(
      () => salesOrderChargesTable.id,
      { onDelete: 'set null' }
    ),
    salesOrderId: varchar('sales_order_id').references(
      () => salesOrdersTable.id,
      { onDelete: 'set null' }
    ),
    chargeId: varchar('charge_id').references(() => restaurantChargesTable.id, {
      onDelete: 'set null'
    }),
    sortOrder: integer('sort_order').notNull(),

    name: varchar('name').notNull(),
    type: chargeTypeEnum('type').notNull(),
    value: commonFieldDefs.priceRequired('value'),
    apply: discountApplyEnum('apply').notNull(),

    isTaxable: boolean('is_taxable').notNull().default(false),
    taxClassId: varchar('tax_class_id').references(() => taxClassesTable.id, {
      onDelete: 'restrict'
    }),
    taxCalculationType: taxCalculationTypeEnum(
      'tax_calculation_type'
    ).notNull(),

    amount: commonFieldDefs.priceRequired('amount'),
    subtotal: commonFieldDefs.priceRequired('subtotal'),
    totalTax: commonFieldDefs.priceRequired('total_tax'),
    total: commonFieldDefs.priceRequired('total'),

    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.invoiceId),
    index().on(table.salesOrderChargeId),
    index().on(table.salesOrderId),
    index().on(table.chargeId),
    index().on(table.taxClassId),
    taxClassMatchesTaxableCheck('invoice_charges_taxable_has_tax_class', table),
    nonNegativeCheck('invoice_charges_amounts_non_negative', [
      table.value,
      table.amount,
      table.subtotal,
      table.totalTax,
      table.total
    ])
  ]
)

export const invoiceChargeTaxRatesTable = pgTable(
  'invoice_charge_tax_rates',
  {
    id: commonFieldDefs.id('invoice_charge_tax_rate'),
    invoiceChargeId: varchar('invoice_charge_id')
      .notNull()
      .references(() => invoiceChargesTable.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull(),
    name: varchar('name').notNull(),
    rate: decimal('rate', { precision: 10, scale: 4 }).notNull(),
    exemptionType: taxExemptionTypeEnum('exemption_type').notNull(),
    exemptionValue: commonFieldDefs.priceRequired('exemption_value'),
    /** Taxable base and tax amount for this rate on this charge, at scale. */
    taxable: commonFieldDefs.priceRequired('taxable'),
    amount: commonFieldDefs.priceRequired('amount'),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.invoiceChargeId),
    nonNegativeCheck('invoice_charge_tax_rates_amounts_non_negative', [
      table.rate,
      table.exemptionValue,
      table.taxable,
      table.amount
    ])
  ]
)

/**
 * Per-invoice tax table: one row per (name, rate) with the taxable base and
 * the tax amount as the invoice prints them. Exact under both rounding
 * policies, whereas summing item rows is only exact under `line`. Future
 * reports aggregate this table.
 */
export const invoiceTaxSummaryTable = pgTable(
  'invoice_tax_summary',
  {
    id: commonFieldDefs.id('invoice_tax_summary'),
    invoiceId: varchar('invoice_id')
      .notNull()
      .references(() => invoicesTable.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull(),
    name: varchar('name').notNull(),
    rate: decimal('rate', { precision: 10, scale: 4 }).notNull(),
    taxable: commonFieldDefs.priceRequired('taxable'),
    amount: commonFieldDefs.priceRequired('amount'),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.invoiceId),
    nonNegativeCheck('invoice_tax_summary_amounts_non_negative', [
      table.rate,
      table.taxable,
      table.amount
    ])
  ]
)

export const paymentCounterTable = pgTable(
  'payment_counter',
  {
    restaurantId: varchar('restaurant_id')
      .primaryKey()
      .references(() => restaurantsTable.id, { onDelete: 'cascade' }),
    counter: integer('counter').notNull().default(0)
  },
  table => [
    nonNegativeCheck('payment_counter_counter_non_negative', [table.counter])
  ]
)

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
    invoiceId: varchar('invoice_id')
      .notNull()
      .references(() => invoicesTable.id, { onDelete: 'cascade' }),
    status: paymentStatusEnum('status').notNull().default('completed'),
    method: paymentMethodEnum('method').notNull(),
    paymentReference: varchar('payment_reference', { length: 255 }),
    currencyCode: varchar('currency_code', { length: 3 }).notNull(),
    amount: commonFieldDefs.priceRequired('amount'),
    refundedAmount: commonFieldDefs.priceRequired('refunded_amount'),
    receivedAt: commonFieldDefs.date('received_at').notNull().defaultNow(),
    recordedByUserId: varchar('recorded_by_user_id').references(
      () => usersTable.id,
      { onDelete: 'set null' }
    ),
    notes: text('notes'),
    voidedAt: commonFieldDefs.date('voided_at'),
    voidedByUserId: varchar('voided_by_user_id').references(
      () => usersTable.id,
      { onDelete: 'set null' }
    ),
    voidReason: text('void_reason'),
    isDemo: commonFieldDefs.isDemo,
    ...commonFieldDefs.dates
  },
  table => [
    unique().on(table.restaurantId, table.paymentNumber),
    index().on(table.restaurantId),
    index().on(table.invoiceId),
    index().on(table.invoiceId, table.status),
    index().on(table.restaurantId, table.receivedAt),
    index().on(table.restaurantId, table.method, table.receivedAt),
    index().on(table.restaurantId, table.status),
    index().on(table.recordedByUserId),
    index().on(table.voidedByUserId),
    nonNegativeCheck('payments_amounts_non_negative', [
      table.amount,
      table.refundedAmount
    ]),
    check(
      'payments_refunded_not_exceed_amount',
      sql`${table.refundedAmount} <= ${table.amount}`
    )
  ]
)

export const paymentRefundsTable = pgTable(
  'payment_refunds',
  {
    id: commonFieldDefs.id('payment_refund'),
    paymentId: varchar('payment_id')
      .notNull()
      .references(() => paymentsTable.id, { onDelete: 'cascade' }),
    method: paymentMethodEnum('method').notNull(),
    paymentReference: varchar('payment_reference', { length: 255 }),
    currencyCode: varchar('currency_code', { length: 3 }).notNull(),
    amount: commonFieldDefs.priceRequired('amount'),
    reason: text('reason').notNull(),
    refundedAt: commonFieldDefs.date('refunded_at').notNull().defaultNow(),
    recordedByUserId: varchar('recorded_by_user_id').references(
      () => usersTable.id,
      { onDelete: 'set null' }
    ),
    isDemo: commonFieldDefs.isDemo,
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.paymentId),
    index().on(table.refundedAt),
    index().on(table.recordedByUserId),
    nonNegativeCheck('payment_refunds_amount_non_negative', [table.amount])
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
    isDemo: commonFieldDefs.isDemo,
    ...commonFieldDefs.dates
  },
  table => [
    uniqueIndex('order_reviews_sales_order_id_unique_idx').on(
      table.salesOrderId
    ),
    index().on(table.restaurantId, table.createdAt),
    index().on(table.restaurantId, table.rating),
    index().on(table.guestSessionId),
    check('order_reviews_rating_range', sql`${table.rating} BETWEEN 1 AND 5`)
  ]
)

export const supportTicketCounterTable = pgTable(
  'support_ticket_counter',
  {
    id: integer('id').primaryKey().default(1),
    counter: integer('counter').notNull().default(0)
  },
  table => [
    nonNegativeCheck('support_ticket_counter_counter_non_negative', [
      table.counter
    ])
  ]
)

export const supportTicketsTable = pgTable(
  'support_tickets',
  {
    id: commonFieldDefs.id('support_ticket'),
    ticketNumber: varchar('ticket_number')
      .notNull()
      .unique()
      .$defaultFn(() => ''),
    restaurantId: varchar('restaurant_id').references(
      () => restaurantsTable.id,
      { onDelete: 'set null' }
    ),
    userId: varchar('user_id').references(() => usersTable.id, {
      onDelete: 'set null'
    }),
    subject: varchar('subject').notNull(),

    status: supportTicketStatusEnum('status').notNull().default('open'),
    priority: supportTicketPriorityEnum('priority'),

    resolvedAt: commonFieldDefs.date('resolved_at'),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.userId),
    index().on(table.userId, table.createdAt),
    index().on(table.restaurantId),
    index().on(table.restaurantId, table.createdAt),
    index().on(table.restaurantId, table.status),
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

export const feedbacksTable = pgTable(
  'feedbacks',
  {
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
  },
  table => [
    index().on(table.userId),
    index().on(table.restaurantId),
    index().on(table.restaurantId, table.createdAt),
    check('feedbacks_rating_range', sql`${table.rating} BETWEEN 1 AND 5`)
  ]
)

export const contactLeadsTable = pgTable(
  'contact_leads',
  {
    id: commonFieldDefs.id('contact_lead'),
    name: varchar('name').notNull(),
    email: varchar('email').notNull(),
    phone: varchar('phone'),
    subject: varchar('subject').notNull(),
    message: text('message').notNull(),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.createdAt)]
)

/**
 * Singleton marker that records a successful `seedDatabase` run.
 * Existence of {@link SEED_RUN_MARKER_ID} means the seed script should no-op.
 */
export const SEED_RUN_MARKER_ID = 'seed_run_default'

export const seedRunsTable = pgTable('seed_runs', {
  id: varchar('id').primaryKey(),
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
      .references(() => usersTable.id, { onDelete: 'restrict' }),
    // Nullable: scopes upload to a restaurant for cleanup purposes.
    // `restrict` is what forces deleteRestaurantAction to unlink uploads (and
    // delete the objects) before the restaurant row goes.
    restaurantId: varchar('restaurant_id').references(
      () => restaurantsTable.id,
      { onDelete: 'restrict' }
    ),
    ...commonFieldDefs.dates
  },
  table => [
    index().on(table.uploadedBy),
    index().on(table.restaurantId),
    index().on(table.isTemp, table.createdAt),
    nonNegativeCheck('file_uploads_size_non_negative', [table.size])
  ]
)
