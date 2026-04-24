/**
 * @fileoverview Database Setup Script for PostgreSQL Functions and Triggers
 *
 * This script initializes the PostgreSQL database with custom SQL functions
 * and triggers that cannot be managed by Drizzle ORM migrations.
 *
 * The script sets up per-restaurant auto-incrementing counters for:
 *   - Sales Order Numbers (ORD-YYYY-000001)
 *   - Invoice Numbers    (INV-000001)
 *   - Payment Numbers    (PAY-000001)
 *
 * Architecture:
 *   - Counter functions  → atomic upsert on counter tables, return formatted string
 *   - Trigger functions  → called by BEFORE INSERT triggers on each table
 *   - Triggers           → auto-fill number columns without any app-level raw SQL
 *
 * This means Drizzle `.insert()` calls never need to pass orderNumber /
 * invoiceNumber / paymentNumber — the DB fills them automatically.
 *
 * All functions and triggers are idempotent (CREATE OR REPLACE).
 *
 * @requires DATABASE_URL - PostgreSQL connection string
 * @requires PostgreSQL 15+
 *
 * @example
 * ```bash
 * # Run via package.jORDn script (typically before drizzle-kit push)
 * bun db:push
 *
 * # Or run directly
 * bun ./src/scripts/setup-db.ts
 * ```
 *
 * @see {@link ../db/schema.ts} Counter table definitions
 */

import { sql } from 'drizzle-orm'
import { db } from '~/db'

/**
 * Executes all DB setup statements.
 * Safe to re-run at any time — everything is CREATE OR REPLACE.
 *
 * @async
 * @returns {Promise<void>}
 * @throws {Error} If database connection fails
 * @throws {Error} If user lacks DDL privileges
 */
async function main() {
  // ===========================================================================
  // SECTION 1: Subscription Invoice Counter
  // ===========================================================================

  /**
   * Atomically increments the global subscription invoice counter and returns
   * a formatted invoice number.
   *
   * Format: INV-NNNNNNNN (padded to 8 digits)
   *
   * Single-row upsert pattern using id=1 as the lock to generate globally
   * sequential invoice numbers for platform subscriptions.
   *
   * @returns {TEXT} e.g. "INV-00000001"
   */
  await db.execute(sql`CREATE OR REPLACE FUNCTION get_next_subscription_invoice_number()
RETURNS TEXT AS $$
DECLARE
    new_number INTEGER;
BEGIN
    -- Single-row upsert pattern using id=1 as the lock
    INSERT INTO subscription_invoice_counter (id, counter)
    VALUES (1, 1)
    ON CONFLICT (id)
    DO UPDATE
    SET counter = subscription_invoice_counter.counter + 1
    RETURNING counter INTO new_number;

    -- Format: INV-NNNNNN (padded to 8 digits)
    RETURN 'INV-'|| LPAD(new_number::TEXT, 8, '0');
END;
$$ LANGUAGE plpgsql;`)

  // ===========================================================================
  // SECTION 2: Sales Order Counter
  // ===========================================================================

  /**
   * Atomically increments the per-restaurant, per-year sales order counter
   * and returns a formatted order number.
   *
   * Format: ORD-YYYY-NNNNNN (e.g. ORD-2026-000001)
   *
   * Counter resets to 1 at the start of each calendar year per restaurant,
   * which makes numbers shorter and year-scoped for easy filtering.
   *
   * Atomicity guarantee:
   *   INSERT ... ON CONFLICT ... DO UPDATE is a single atomic operation in
   *   Postgres — no two concurrent calls can receive the same counter value.
   *
   * @param {TEXT} p_restaurant_id - The restaurant's ID (CUID)
   * @returns {TEXT} e.g. "ORD-2026-000001"
   */
  await db.execute(sql`
    CREATE OR REPLACE FUNCTION get_next_sales_order_number(p_restaurant_id TEXT)
    RETURNS TEXT AS $$
    DECLARE
        current_year INTEGER := EXTRACT(YEAR FROM CURRENT_DATE);
        new_number   INTEGER;
    BEGIN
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
    CREATE OR REPLACE TRIGGER set_sales_order_number
    BEFORE INSERT ON sales_orders
    FOR EACH ROW EXECUTE FUNCTION trg_set_sales_order_number();
  `)

  // ===========================================================================
  // SECTION 3: Invoice Counter
  // ===========================================================================

  /**
   * Atomically increments the per-restaurant invoice counter and returns
   * a formatted invoice number.
   *
   * Format: INV-NNNNNN (e.g. INV-000001)
   *
   * Globally sequential per restaurant — no year reset. Simpler for customers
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
    CREATE OR REPLACE TRIGGER set_invoice_number
    BEFORE INSERT ON invoices
    FOR EACH ROW EXECUTE FUNCTION trg_set_invoice_number();
  `)

  // ===========================================================================
  // SECTION 4: Payment Counter
  // ===========================================================================

  /**
   * Atomically increments the per-restaurant payment counter and returns
   * a formatted payment reference number.
   *
   * Format: PAY-NNNNNN (e.g. PAY-000001)
   *
   * Payment numbers are intentionally NOT year-scoped — a globally sequential
   * PAY number per restaurant is easier for reconciliation with Razorpay /
   * Stripe webhooks and bank statements.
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
    CREATE OR REPLACE TRIGGER set_payment_number
    BEFORE INSERT ON payments
    FOR EACH ROW EXECUTE FUNCTION trg_set_payment_number();
  `)

  // ===========================================================================
  // SECTION 5: Support Ticket Counter Function
  // ===========================================================================

  /**
   * Create a function to generate sequential support ticket numbers.
   *
   * Format: TICKET-NNNNNN (e.g., TICKET-000001)
   *
   * Ticket numbers are used for:
   * - Customer communication reference
   * - Support team tracking
   * - SLA monitoring and reporting
   *
   * @returns {string} Formatted ticket number (e.g., "TICKET-000001")
   */
  await db.execute(sql`CREATE OR REPLACE FUNCTION get_next_support_ticket_number()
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

    -- Format: TICKET-NNNNNN (padded to 6 digits)
    RETURN 'TICKET-'|| LPAD(new_number::TEXT, 6, '0');
END;
$$ LANGUAGE plpgsql;`)

  console.info('✅ DB setup complete')
}

// Execute the main function and exit the process when complete
if (import.meta.main) main().then(() => process.exit())
