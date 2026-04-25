import { drizzle } from 'drizzle-orm/postgres-js'
import { env } from '~/env'
import * as relations from './relations'
import * as schema from './schema'

/**
 * Drizzle ORM database client for PostgreSQL
 * Configured with:
 * - Schema definitions for all tables
 * - Relationship definitions for joins and associations
 * - Connection URL from environment variables
 *
 * Use this instance throughout the application for all database operations
 *
 * @example
 * const users = await db.query.usersTable.findMany()
 * const newUser = await db.insert(usersTable).values({ email: 'user@example.com' })
 */
export const db = drizzle(env.DATABASE_URL, {
  schema: { ...schema, ...relations }
})

export type DbTx = Parameters<Parameters<(typeof db)['transaction']>[0]>[0]
