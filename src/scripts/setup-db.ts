/**
 * @fileoverview Database Setup Script for PostgreSQL Extensions and Functions
 *
 * This script initializes the PostgreSQL database with required extensions
 * and custom SQL functions that cannot be managed by Drizzle ORM migrations.
 *
 * The script sets up:
 * 1. PGVector extension for AI/ML vector similarity search
 * 2. Auto-incrementing counter functions for various document types:
 *    - Sales Order Numbers (SO-YYYY-000001)
 *    - Invoice Numbers (INV-000001)
 *    - Payment Numbers (PAY-000001)
 *
 * These PostgreSQL functions use atomic operations to ensure unique,
 * sequential numbering even under concurrent access.
 *
 * @requires DATABASE_URL - PostgreSQL connection string
 * @requires PostgreSQL 15+ with superuser or extension creation privileges
 *
 * @example
 * ```bash
 * # Run via package.json script (typically before drizzle-kit push)
 * bun db:push
 *
 * # Or run directly
 * bun ./src/scripts/setup-db.ts
 * ```
 *
 * @see {@link https://github.com/pgvector/pgvector} PGVector extension
 * @see {@link ../db/schema.ts} Counter table definitions
 */

import { sql } from 'drizzle-orm'
import { db } from '~/db'

/**
 * Main function that sets up database extensions and stored procedures.
 *
 * This function executes raw SQL statements to:
 * 1. Enable the pgvector extension for vector similarity search
 * 2. Create counter functions for document numbering
 *
 * All functions use PL/pgSQL and are idempotent (CREATE OR REPLACE).
 *
 * @async
 * @returns {Promise<void>} Exits with code 0 on success
 *
 * @throws {Error} If database connection fails
 * @throws {Error} If user lacks privileges to create extensions
 */
async function main() {
  // ===========================================================================
  // SECTION 1: PostgreSQL Extensions
  // ===========================================================================

  /**
   * Enable PGVector extension for vector similarity search.
   *
   * PGVector enables:
   * - Storing high-dimensional vectors (e.g., 1536-dim embeddings)
   * - Efficient vector similarity search using various distance metrics
   * - Integration with AI/ML pipelines for semantic search
   *
   * The extension must be installed on the PostgreSQL server.
   * On managed databases (Supabase, Neon), this is usually pre-installed.
   *
   * @see {@link https://github.com/pgvector/pgvector} Installation guide
   */
  await db.execute(sql`CREATE EXTENSION IF NOT EXISTS vector;`)

  // ===========================================================================
  // SECTION 2: Sales Order Counter Function
  // ===========================================================================

  /**
   * Create a function to generate sequential sales order numbers.
   *
   * Format: SO-YYYY-NNNNNN (e.g., SO-2026-000001)
   *
   * Features:
   * - Year-based counter that resets each year
   * - Zero-padded 6-digit sequence number
   * - Atomic increment using INSERT ... ON CONFLICT
   * - Thread-safe for concurrent order creation
   *
   * How it works:
   * 1. Attempts to INSERT a new row for current year with counter=1
   * 2. If row exists (CONFLICT), UPDATE increments the counter
   * 3. RETURNING clause captures the new counter value
   * 4. Function returns formatted order number string
   *
   * The ON CONFLICT clause ensures atomicity:
   * - Only one transaction can insert/update at a time
   * - No race conditions or duplicate numbers possible
   *
   * @returns {string} Formatted sales order number (e.g., "SO-2026-000001")
   */
  await db.execute(sql`CREATE OR REPLACE FUNCTION get_next_sales_order_number()
RETURNS TEXT AS $$
DECLARE
    current_year INTEGER := EXTRACT(YEAR FROM CURRENT_DATE);
    new_number INTEGER;
BEGIN
    -- Upsert pattern: Insert new year or increment existing counter
    -- This is atomic and prevents race conditions
    INSERT INTO sales_order_counter (year, counter)
    VALUES (current_year, 1)
    ON CONFLICT (year)
    DO UPDATE SET counter = sales_order_counter.counter + 1
    RETURNING counter INTO new_number;

    -- Format: SO-YYYY-NNNNNN (padded to 6 digits)
    RETURN 'SO-' || current_year || '-' || LPAD(new_number::TEXT, 6, '0');
END;
$$ LANGUAGE plpgsql;`)

  // ===========================================================================
  // SECTION 3: Invoice Counter Function
  // ===========================================================================

  /**
   * Create a function to generate sequential invoice numbers.
   *
   * Format: INV-NNNNNN (e.g., INV-000001)
   *
   * Unlike sales orders, invoice numbers are globally sequential
   * (not year-based) for easier accounting and legal compliance.
   *
   * Uses a single-row counter table with id=1 as a mutex.
   *
   * @returns {string} Formatted invoice number (e.g., "INV-000001")
   */
  await db.execute(sql`CREATE OR REPLACE FUNCTION get_next_invoice_number()
RETURNS TEXT AS $$
DECLARE
    new_number INTEGER;
BEGIN
    -- Single-row upsert pattern using id=1 as the lock
    INSERT INTO invoice_counter (id, counter)
    VALUES (1, 1)
    ON CONFLICT (id)
    DO UPDATE
    SET counter = invoice_counter.counter + 1
    RETURNING counter INTO new_number;

    -- Format: INV-NNNNNN (padded to 6 digits)
    RETURN 'INV-'|| LPAD(new_number::TEXT, 6, '0');
END;
$$ LANGUAGE plpgsql;`)

  // ===========================================================================
  // SECTION 4: Payment Counter Function
  // ===========================================================================

  /**
   * Create a function to generate sequential payment reference numbers.
   *
   * Format: PAY-NNNNNN (e.g., PAY-000001)
   *
   * Payment numbers provide a unique identifier for:
   * - Internal payment tracking
   * - Customer receipts
   * - Bank reconciliation
   *
   * @returns {string} Formatted payment number (e.g., "PAY-000001")
   */
  await db.execute(sql`CREATE OR REPLACE FUNCTION get_next_payment_number()
RETURNS TEXT AS $$
DECLARE
    new_number INTEGER;
BEGIN
    INSERT INTO payment_counter (id, counter)
    VALUES (1, 1)
    ON CONFLICT (id)
    DO UPDATE
    SET counter = payment_counter.counter + 1
    RETURNING counter INTO new_number;

    -- Format: PAY-NNNNNN (padded to 6 digits)
    RETURN 'PAY-'|| LPAD(new_number::TEXT, 6, '0');
END;
$$ LANGUAGE plpgsql;`)
}

// Execute the main function and exit the process when complete
if (import.meta.main) main().then(() => process.exit())
