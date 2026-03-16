/**
 * @fileoverview Drizzle ORM table definitions for the application database.
 *
 * All Postgres enums live in `./enum.ts` and reusable column helpers
 * (CUID IDs, timestamps, decimals, etc.) live in `./common.ts`.
 * This file focuses solely on table structure and indexes.
 */
import {
  boolean,
  decimal,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  varchar
} from 'drizzle-orm/pg-core'
import { commonFieldDefs } from './common'
import {
  colorThemeEnum,
  defaultTheme,
  gstApplicableRuleEnum,
  paymentGatewayIntegrationEnum,
  restrauntUserRoleEnum
} from './enum'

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
  ...commonFieldDefs.dates
})

export const sessionsTable = pgTable('sessions', {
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
})

export const accountsTable = pgTable('accounts', {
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
})

export const verificationsTable = pgTable('verifications', {
  id: commonFieldDefs.id('verification'),
  identifier: text('identifier').notNull(),
  value: text('value').notNull(),
  expiresAt: commonFieldDefs.date('expires_at').notNull(),
  ...commonFieldDefs.dates
})

export const taxClassesTable = pgTable(
  'tax_classes',
  {
    id: commonFieldDefs.id('tax_class'),
    name: varchar('name').notNull(),
    description: text('description'),
    isDefault: boolean('is_default').notNull().default(false),
    isGST: boolean('is_gst').notNull().default(false),
    includedInPrice: boolean('included_in_price').notNull().default(false),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.isDefault)]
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
    validFrom: commonFieldDefs.date('valid_from').notNull(),
    validUntil: commonFieldDefs.date('valid_until').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    gstApplicableRule: gstApplicableRuleEnum('gst_applicable_rule'),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.taxClassId)]
)

export const restrauntsTable = pgTable('restraunts', {
  id: commonFieldDefs.id('restraunt'),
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

  defaultTheme: defaultTheme('default_theme').default('light').notNull(),
  colorTheme: colorThemeEnum('color_theme').default('default').notNull(),

  // India Tax Fields
  gstin: varchar('gstin'),
  pan: varchar('pan'),

  ...commonFieldDefs.dates
})

export const restrauntUsersTable = pgTable(
  'restraunt_users',
  {
    id: commonFieldDefs.id('restraunt_user'),
    restrauntId: varchar('restraunt_id')
      .notNull()
      .references(() => restrauntsTable.id, { onDelete: 'cascade' }),
    userId: varchar('user_id')
      .notNull()
      .references(() => usersTable.id, { onDelete: 'cascade' }),
    role: restrauntUserRoleEnum('role').default('staff').notNull(),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.restrauntId), index().on(table.userId)]
)

export type PaymentGatewayConfig = {
  id: string
  secret: string
}

export const paymentGatewaysTable = pgTable(
  'payment_gateways',
  {
    id: commonFieldDefs.id('payment_gateways'),
    name: varchar('name').notNull(),
    integration: paymentGatewayIntegrationEnum().notNull(),
    config: jsonb('config').$type<PaymentGatewayConfig>().notNull(),
    isActive: commonFieldDefs.isActive,
    restrauntId: varchar('restaurant_id')
      .notNull()
      .references(() => restrauntsTable.id, { onDelete: 'cascade' }),
    ...commonFieldDefs.dates
  },
  table => [index().on(table.restrauntId)]
)
