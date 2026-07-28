/**
 * @fileoverview Database Setup Script for PostgreSQL Functions and Triggers
 *
 * This script initializes the PostgreSQL database with custom SQL functions
 * and triggers that cannot be managed by Drizzle ORM migrations.
 *
 * The script sets up auto-incrementing counters for:
 *   - Sales order numbers (`ORD-YYYY-000001`): per restaurant and year
 *   - Invoice numbers (`INV-000001`): per restaurant
 *   - Payment numbers (`PAY-000001`): per restaurant
 *   - Support tickets (`TICKET-000001`): global
 *
 * Architecture:
 *   - Counter functions  → atomic upsert on counter tables, return formatted string
 *   - Trigger functions  → called by BEFORE INSERT triggers on each table
 *   - Triggers           → auto-fill number columns without any app-level raw SQL
 *
 * This means Drizzle `.insert()` calls never need to pass orderNumber /
 * The database assigns `invoiceNumber`, `paymentNumber`, and `ticketNumber`.
 *
 * All functions and triggers are idempotent (CREATE OR REPLACE).
 *
 * @example
 * ```bash
 * # Run with the package.json script before drizzle-kit push.
 * bun db:push
 *
 * # Or run directly
 * bun ./src/scripts/setup-db.ts
 * ```
 *
 * @see {@link ../db/schema.ts} Counter table definitions
 */

import { sql, type SQL } from 'drizzle-orm'

type SetupDbClient = {
  execute: (query: SQL) => Promise<unknown>
}

/**
 * Installs all custom DB functions and triggers on the given client.
 * Safe to re-run at any time - everything is CREATE OR REPLACE.
 */
export async function setupDatabase(db: SetupDbClient): Promise<void> {
  // ===========================================================================
  // SECTION 1: Sales Order Counter
  // ===========================================================================

  /**
   * Atomically increments the per-restaurant, per-year sales order counter
   * and returns a formatted order number.
   *
   * Format: ORD-YYYY-NNNNNN (e.g. ORD-2026-000001)
   *
   * Counter resets to 1 at the start of each calendar year per restaurant,
   * which shortens the number and scopes it to a year.
   *
   * The year is the restaurant's, taken from `restaurants.timezone`, so a
   * restaurant whose local year has already turned over does not keep issuing
   * numbers stamped with the previous one. An unusable stored zone falls back
   * to UTC rather than raising, since this runs inside the insert path and must
   * never be the reason an order cannot be placed.
   *
   * Atomicity guarantee:
   *   INSERT ... ON CONFLICT ... DO UPDATE is a single atomic operation in
   *   Postgres - no two concurrent calls can receive the same counter value.
   *
   * @param {TEXT} p_restaurant_id - The restaurant's ID (CUID)
   * @param {TIMESTAMPTZ} p_at - The instant to take the year from. Defaults to
   *   now(); the trigger never passes it, and tests use it to pin a date.
   * @returns {TEXT} e.g. "ORD-2026-000001"
   */
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION get_next_sales_order_number(
        p_restaurant_id TEXT,
        p_at TIMESTAMPTZ DEFAULT now()
    )
    RETURNS TEXT AS $$
    DECLARE
        restaurant_tz TEXT;
        current_year  INTEGER;
        new_number    INTEGER;
    BEGIN
        SELECT timezone INTO restaurant_tz
        FROM restaurants
        WHERE id = p_restaurant_id;

        BEGIN
            current_year := EXTRACT(
                YEAR FROM (p_at AT TIME ZONE COALESCE(restaurant_tz, 'UTC'))
            );
        EXCEPTION WHEN OTHERS THEN
            current_year := EXTRACT(YEAR FROM (p_at AT TIME ZONE 'UTC'));
        END;

        INSERT INTO sales_order_counter (restaurant_id, year, counter)
        VALUES (p_restaurant_id, current_year, 1)
        ON CONFLICT (restaurant_id, year)
        DO UPDATE SET counter = sales_order_counter.counter + 1
        RETURNING counter INTO new_number;

        RETURN 'ORD-' || current_year || '-' || LPAD(new_number::TEXT, 6, '0');
    END;
    $$ LANGUAGE plpgsql;
  `)

  /**
   * BEFORE INSERT trigger function for the sales_orders table.
   *
   * Calls get_next_sales_order_number(NEW.restaurant_id) and writes the result
   * into NEW.order_number before the row is committed.
   *
   * The NULL/empty guard lets you bypass the trigger by supplying your own
   * order_number value (e.g. when seeding or migrating historical data).
   */
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION trg_set_sales_order_number()
    RETURNS TRIGGER AS $$
    BEGIN
        IF NEW.order_number IS NULL OR NEW.order_number = '' THEN
            NEW.order_number := get_next_sales_order_number(NEW.restaurant_id);
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `)

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS sales_orders (
      id TEXT PRIMARY KEY
    );
  `)

  await db.execute(sql`
    CREATE OR REPLACE TRIGGER set_sales_order_number
    BEFORE INSERT ON sales_orders
    FOR EACH ROW EXECUTE FUNCTION trg_set_sales_order_number();
  `)

  // ===========================================================================
  // SECTION 2: Invoice Counter
  // ===========================================================================

  /**
   * Atomically increments the per-restaurant invoice counter and returns
   * a formatted invoice number.
   *
   * Format: INV-NNNNNN (e.g. INV-000001)
   *
   * Globally sequential per restaurant - no year reset. Simpler for customers
   * to reference and easier for bank/payment reconciliation.
   *
   * @param {TEXT} p_restaurant_id - The restaurant's ID (CUID)
   * @returns {TEXT} e.g. "INV-000001"
   */
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION get_next_invoice_number(p_restaurant_id TEXT)
    RETURNS TEXT AS $$
    DECLARE
        new_number INTEGER;
    BEGIN
        INSERT INTO invoice_counter (restaurant_id, counter)
        VALUES (p_restaurant_id, 1)
        ON CONFLICT (restaurant_id)
        DO UPDATE SET counter = invoice_counter.counter + 1
        RETURNING counter INTO new_number;

        RETURN 'INV-' || LPAD(new_number::TEXT, 6, '0');
    END;
    $$ LANGUAGE plpgsql;
  `)

  /**
   * BEFORE INSERT trigger function for the invoices table.
   * Auto-fills invoice_number from get_next_invoice_number(NEW.restaurant_id).
   */
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION trg_set_invoice_number()
    RETURNS TRIGGER AS $$
    BEGIN
        IF NEW.invoice_number IS NULL OR NEW.invoice_number = '' THEN
            NEW.invoice_number := get_next_invoice_number(NEW.restaurant_id);
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `)

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY
    );
  `)

  await db.execute(sql`
    CREATE OR REPLACE TRIGGER set_invoice_number
    BEFORE INSERT ON invoices
    FOR EACH ROW EXECUTE FUNCTION trg_set_invoice_number();
  `)

  // ===========================================================================
  // SECTION 3: Payment Counter
  // ===========================================================================

  /**
   * Atomically increments the per-restaurant payment counter and returns
   * a formatted payment reference number.
   *
   * Format: PAY-NNNNNN (e.g. PAY-000001)
   *
   * Payment numbers are intentionally NOT year-scoped - a globally sequential
   * PAY number per restaurant is easier for reconciliation and bank statements.
   *
   * @param {TEXT} p_restaurant_id - The restaurant's ID (CUID)
   * @returns {TEXT} e.g. "PAY-000001"
   */
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION get_next_payment_number(p_restaurant_id TEXT)
    RETURNS TEXT AS $$
    DECLARE
        new_number INTEGER;
    BEGIN
        INSERT INTO payment_counter (restaurant_id, counter)
        VALUES (p_restaurant_id, 1)
        ON CONFLICT (restaurant_id)
        DO UPDATE SET counter = payment_counter.counter + 1
        RETURNING counter INTO new_number;

        RETURN 'PAY-' || LPAD(new_number::TEXT, 6, '0');
    END;
    $$ LANGUAGE plpgsql;
  `)

  /**
   * BEFORE INSERT trigger function for the payments table.
   * Auto-fills payment_number from get_next_payment_number(NEW.restaurant_id).
   */
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION trg_set_payment_number()
    RETURNS TRIGGER AS $$
    BEGIN
        IF NEW.payment_number IS NULL OR NEW.payment_number = '' THEN
            NEW.payment_number := get_next_payment_number(NEW.restaurant_id);
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `)

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY
    );
  `)

  await db.execute(sql`
    CREATE OR REPLACE TRIGGER set_payment_number
    BEFORE INSERT ON payments
    FOR EACH ROW EXECUTE FUNCTION trg_set_payment_number();
  `)

  // ===========================================================================
  // SECTION 4: Support Ticket Counter
  // ===========================================================================

  /**
   * Atomically increments the global support ticket counter and returns
   * a formatted ticket number.
   *
   * Format: TICKET-NNNNNN (e.g., TICKET-000001)
   *
   * Ticket numbers are used for customer communication reference, support
   * team tracking, SLA monitoring and reporting.
   *
   * @returns {TEXT} e.g. "TICKET-000001"
   */
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION get_next_support_ticket_number()
    RETURNS TEXT AS $$
    DECLARE
        new_number INTEGER;
    BEGIN
        INSERT INTO support_ticket_counter (id, counter)
        VALUES (1, 1)
        ON CONFLICT (id)
        DO UPDATE
        SET counter = support_ticket_counter.counter + 1
        RETURNING counter INTO new_number;

        RETURN 'TICKET-' || LPAD(new_number::TEXT, 6, '0');
    END;
    $$ LANGUAGE plpgsql;
  `)

  /**
   * BEFORE INSERT trigger function for the support_tickets table.
   * Auto-fills ticket_number from get_next_support_ticket_number().
   * The NULL/empty guard allows seeding with an explicit ticket_number.
   */
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION trg_set_support_ticket_number()
    RETURNS TRIGGER AS $$
    BEGIN
        IF NEW.ticket_number IS NULL OR NEW.ticket_number = '' THEN
            NEW.ticket_number := get_next_support_ticket_number();
        END IF;
        RETURN NEW;
    END;
    $$ LANGUAGE plpgsql;
  `)

  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS support_tickets (
      id TEXT PRIMARY KEY
    );
  `)
  await db.execute(sql`
    CREATE OR REPLACE TRIGGER set_support_ticket_number
    BEFORE INSERT ON support_tickets
    FOR EACH ROW EXECUTE FUNCTION trg_set_support_ticket_number();
  `)
}

async function main() {
  const { db } = await import('~/db')
  await setupDatabase(db)
  console.info('✅ DB setup complete')
}

// Execute the main function and exit the process when complete
if (import.meta.main) main().then(() => process.exit())
