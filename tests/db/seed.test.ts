import { PGlite } from '@electric-sql/pglite'
import { describe, expect, test } from 'bun:test'
import { pushSchema } from 'drizzle-kit/api'
import { drizzle } from 'drizzle-orm/pglite'
import * as relations from '~/db/relations'
import * as schema from '~/db/schema'
import { seedDatabase } from '~/scripts/seed'
import { setupDatabase } from '~/scripts/setup-db'

/**
 * The seed script writes around Zod, straight through the schema, so it is the
 * one thing that exercises every CHECK constraint, foreign key, and trigger
 * against realistic data in one go. A constraint that is too strict to seed a
 * plausible restaurant is too strict to ship.
 *
 * This runs on its own PGlite instance rather than the shared test database:
 * seeded plans, users, and restaurants would otherwise leak into every other
 * suite in the same worker and break their counts.
 */
describe('seed script', () => {
  test('applies cleanly against the current schema', async () => {
    // Own PGlite instance (not the shared preload one). Same Emscripten
    // proc_exit side effect as tests/setup/pglite-db.ts.
    const exitCodeBeforePglite = process.exitCode

    const client = new PGlite()
    const db = drizzle({ client, schema: { ...schema, ...relations } })

    const { apply, hasDataLoss } = await pushSchema(
      schema,
      db as unknown as Parameters<typeof pushSchema>[1]
    )
    expect(hasDataLoss).toBe(false)
    await apply()
    await setupDatabase(db as unknown as Parameters<typeof setupDatabase>[0])

    // Sample data on: it writes orders, invoices, payments, and refunds, so
    // this run exercises far more of the schema than the base seed alone.
    await seedDatabase(db as unknown as Parameters<typeof seedDatabase>[0], {
      demoData: true
    })

    const counts = await Promise.all(
      [
        schema.usersTable,
        schema.plansTable,
        schema.restaurantsTable,
        schema.menuItemsTable,
        schema.subscriptionsTable,
        schema.salesOrdersTable,
        schema.invoicesTable,
        schema.paymentsTable
      ].map(async table => (await db.select().from(table)).length)
    )
    for (const count of counts) expect(count).toBeGreaterThan(0)

    if (process.exitCode === 99) {
      process.exitCode =
        exitCodeBeforePglite !== undefined && exitCodeBeforePglite !== 99
          ? exitCodeBeforePglite
          : 0
    }
  }, 120_000)
})
