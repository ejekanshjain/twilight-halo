import { PGlite } from '@electric-sql/pglite'
import { describe, expect, test } from 'bun:test'
import { pushSchema } from 'drizzle-kit/api'
import { drizzle } from 'drizzle-orm/pglite'
import * as relations from '~/db/relations'
import * as schema from '~/db/schema'
import { isStoredImageValue } from '~/lib/image-url'
import { money } from '~/lib/money'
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
    const first = await seedDatabase(
      db as unknown as Parameters<typeof seedDatabase>[0],
      { demoData: true }
    )
    expect(first.skipped).toBe(false)

    const counts = await Promise.all(
      [
        schema.usersTable,
        schema.plansTable,
        schema.restaurantsTable,
        schema.menuItemsTable,
        schema.subscriptionsTable,
        schema.salesOrdersTable,
        schema.invoicesTable,
        schema.paymentsTable,
        schema.seedRunsTable
      ].map(async table => (await db.select().from(table)).length)
    )
    for (const count of counts) expect(count).toBeGreaterThan(0)

    const seedRuns = await db.select().from(schema.seedRunsTable)
    expect(seedRuns).toHaveLength(1)
    expect(seedRuns[0]!.id).toBe(schema.SEED_RUN_MARKER_ID)

    // Seeded images must be omitted or stored as upload/data values, never as
    // bare https URLs that fail image validation on later edits.
    const logos = await db
      .select({ logoUrl: schema.restaurantsTable.logoUrl })
      .from(schema.restaurantsTable)
    for (const row of logos) {
      if (row.logoUrl == null) continue
      expect(isStoredImageValue(row.logoUrl)).toBe(true)
    }

    const categoryImages = await db
      .select({ imageUrl: schema.menuCategoriesTable.imageUrl })
      .from(schema.menuCategoriesTable)
    for (const row of categoryImages) {
      if (row.imageUrl == null) continue
      expect(isStoredImageValue(row.imageUrl)).toBe(true)
    }

    const itemImages = await db
      .select({ url: schema.menuItemImagesTable.url })
      .from(schema.menuItemImagesTable)
    for (const row of itemImages) {
      expect(isStoredImageValue(row.url)).toBe(true)
    }

    // The US and UK restaurants each carry one charge that their generated
    // orders apply; the Indian restaurant carries none.
    const restaurants = await db.query.restaurantsTable.findMany({
      columns: { country: true },
      with: {
        charges: { columns: { name: true } },
        salesOrders: {
          columns: {
            source: true,
            itemSubtotal: true,
            chargeSubtotal: true,
            subTotal: true
          },
          with: { charges: { columns: { name: true } } }
        }
      }
    })
    const byCountry = new Map(restaurants.map(row => [row.country, row]))
    expect(byCountry.get('US')!.charges.map(c => c.name)).toEqual([
      'Packaging fee'
    ])
    expect(byCountry.get('GB')!.charges.map(c => c.name)).toEqual([
      'Service charge'
    ])
    expect(byCountry.get('IN')!.charges).toEqual([])
    for (const row of restaurants) {
      for (const order of row.salesOrders) {
        const expected = row.charges.length && order.source === 'qr' ? 1 : 0
        if (order.source === 'qr') {
          expect(order.charges).toHaveLength(expected)
        }
        expect(
          money(order.itemSubtotal).add(order.chargeSubtotal).eq(order.subTotal)
        ).toBe(true)
      }
    }

    const userCountAfterFirst = (await db.select().from(schema.usersTable))
      .length
    const second = await seedDatabase(
      db as unknown as Parameters<typeof seedDatabase>[0],
      { demoData: true }
    )
    expect(second.skipped).toBe(true)
    expect((await db.select().from(schema.usersTable)).length).toBe(
      userCountAfterFirst
    )
    expect((await db.select().from(schema.seedRunsTable)).length).toBe(1)

    // An open instance keeps its timers armed. Suites that pin the clock later
    // turn those timers into a TimeoutOverflowWarning loop.
    await client.close()

    if (process.exitCode === 99) {
      process.exitCode =
        exitCodeBeforePglite !== undefined && exitCodeBeforePglite !== 99
          ? exitCodeBeforePglite
          : 0
    }
  }, 120_000)
})
