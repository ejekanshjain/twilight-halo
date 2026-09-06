/**
 * @fileoverview Reusable Drizzle ORM column definitions shared across all DB tables.
 *
 * Centralises common patterns (CUID primary keys, timestamps, etc.)
 * so every table schema stays consistent and avoids boilerplate.
 */
import { createId } from '@paralleldrive/cuid2'
import { sql } from 'drizzle-orm'
import {
  boolean,
  check,
  decimal,
  timestamp,
  varchar,
  type AnyPgColumn
} from 'drizzle-orm/pg-core'

export const commonFieldDefs = {
  /** Generates a prefixed CUID2 primary key, such as `user_clx1234567890`. */
  id: (prefix: string) =>
    varchar('id')
      .primaryKey()
      .$defaultFn(() => prefix + '_' + createId()),
  /** Nullable timezone-aware timestamp column. */
  date: (name: string) =>
    timestamp(name, {
      mode: 'date',
      withTimezone: true
    }),
  /** Auto-populated `created_at` and `updated_at` timestamp pair. */
  dates: {
    createdAt: timestamp('created_at', {
      mode: 'date',
      withTimezone: true
    })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp('updated_at', {
      mode: 'date',
      withTimezone: true
    })
      .notNull()
      .$onUpdate(() => sql`NOW()`)
      .defaultNow()
  },
  /** Boolean `is_active` flag, defaults to `true`. */
  isActive: boolean('is_active').notNull().default(true),
  /**
   * Marks a row written by the demo data generator (`~/lib/demo-data`).
   *
   * It exists so "Delete sample data" can find its own rows and nothing else.
   * No query that serves a customer or a report may filter on it: demo rows
   * are ordinary rows everywhere else, which is the point of generating them.
   */
  isDemo: boolean('is_demo').notNull().default(false),
  /**
   * Required money column, defaults to '0'.
   *
   * Scale 4 is the ISO 4217 maximum. The application rounds every value to
   * the restaurant currency's digits (2 for USD, 3 for KWD, 0 for JPY)
   * before writing; the column only caps the worst case.
   */
  priceRequired: (name: string) =>
    decimal(name, { precision: 18, scale: 4 }).notNull().default('0'),
  /** Optional money column (nullable), same scale as `priceRequired`. */
  priceOptional: (name: string) => decimal(name, { precision: 18, scale: 4 })
}

/**
 * CHECK constraint holding every listed column at zero or above.
 *
 * Money and quantity invariants belong in the database, not only in the Zod
 * schemas: the seed script, a `psql` session, and Drizzle Studio all write
 * around Zod. Nullable columns still pass, since a CHECK rejects only a
 * definitively false result.
 */
export const nonNegativeCheck = (name: string, columns: AnyPgColumn[]) =>
  atLeastCheck(name, columns, 0)

/**
 * As {@link nonNegativeCheck}, for columns with a sentinel below zero.
 *
 * The bound is inlined rather than parameterised, since DDL cannot carry bound
 * parameters. It comes from call sites in this file's own schema, never input.
 */
export const atLeastCheck = (
  name: string,
  columns: AnyPgColumn[],
  minimum: number
) =>
  check(
    name,
    sql.join(
      columns.map(
        column => sql`${column} >= ${sql.raw(String(Math.trunc(minimum)))}`
      ),
      sql` AND `
    )
  )

/**
 * `is_taxable` and `tax_class_id` agree: taxable rows carry a class, and
 * non-taxable rows carry none.
 */
export const taxClassMatchesTaxableCheck = (
  name: string,
  table: { isTaxable: AnyPgColumn; taxClassId: AnyPgColumn }
) => check(name, sql`${table.isTaxable} = (${table.taxClassId} IS NOT NULL)`)
