import { expect, test } from 'bun:test'
import { sql } from 'drizzle-orm'
import { db } from '~/db'

/** postgres-js returns a row array; PGlite returns `{ rows }`. */
const toRows = <T>(result: unknown): T[] =>
  Array.isArray(result)
    ? (result as T[])
    : ((result as { rows?: T[] }).rows ?? [])

test('every selectable runtime timezone is supported by Postgres', async () => {
  const rows = toRows<{ name: string }>(
    await db.execute(sql`select name from pg_timezone_names`)
  )
  const postgresZones = new Set(rows.map(row => row.name))

  expect(
    Intl.supportedValuesOf('timeZone').filter(
      timeZone => !postgresZones.has(timeZone)
    )
  ).toEqual([])
})
