/**
 * In-memory Postgres for Bun tests via Electric PGlite (WASM).
 *
 * One instance per Bun worker process:
 *   1. Start PGlite
 *   2. pushSchema from Drizzle table definitions
 *   3. Install functions + triggers (same as production setup-db)
 */
import { PGlite } from '@electric-sql/pglite'
import { pushSchema } from 'drizzle-kit/api'
import { drizzle, type PgliteDatabase } from 'drizzle-orm/pglite'
import * as relations from '~/db/relations'
import * as schema from '~/db/schema'
import { setupDatabase } from '~/scripts/setup-db'

const fullSchema = { ...schema, ...relations }

type TestDatabase = PgliteDatabase<typeof fullSchema>

let initPromise: Promise<TestDatabase> | null = null

async function bootstrap(): Promise<TestDatabase> {
  const client = new PGlite()
  const db = drizzle({ client, schema: fullSchema })

  const { apply, warnings, hasDataLoss } = await pushSchema(
    schema,
    db as unknown as Parameters<typeof pushSchema>[1]
  )
  if (warnings.length) {
    console.warn('[pglite] schema push warnings:', warnings)
  }
  if (hasDataLoss) {
    throw new Error(
      '[pglite] schema push reported data loss on a fresh database. Aborting.'
    )
  }
  await apply()

  await setupDatabase(db as unknown as Parameters<typeof setupDatabase>[0])

  return db
}

/**
 * Idempotent: first call boots PGlite + schema; later calls return the same db.
 * Safe to await from preload (once per worker).
 */
export function initPgliteDatabase(): Promise<TestDatabase> {
  if (!initPromise) {
    initPromise = bootstrap()
  }
  return initPromise
}
