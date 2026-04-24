import { sql } from 'drizzle-orm'
import { db } from '~/db'

const resetDb = async () => {
  await db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE;`)
  await db.execute(sql`CREATE SCHEMA public;`)
}

if (import.meta.main) {
  try {
    await resetDb()
    process.exit(0)
  } catch (err) {
    console.error('Error running reset-db:', err)
    process.exit(1)
  }
}
