/**
 * Readies the local database for filming the product video.
 *
 * Prints a session cookie for the demo restaurant's owner as JSON, so the
 * recording browser signs in without sending a magic link. With `--data`, it
 * first replaces the restaurant's sample trading data so dates end today,
 * including the order, invoice and payment a previous recording created.
 *
 *   bun --conditions=react-server src/video/prepare.ts [--data]
 */

import { makeSignature } from 'better-auth/crypto'
import { and, eq } from 'drizzle-orm'
import { db, type DbTx } from '~/db'
import {
  invoicesTable,
  restaurantsTable,
  restaurantTableSessionsTable,
  restaurantTablesTable,
  restaurantUsersTable,
  salesOrdersTable
} from '~/db/schema'
import { env } from '~/env'
import { auth } from '~/lib/auth'
import { generateDemoData } from '~/lib/demo-data/generate'
import { deleteDemoData } from '~/lib/demo-data/remove'
import { GUEST, RESTAURANT_SLUG, TABLE_NAME } from './cast'

/**
 * Marks the rows a recording created as sample data, so the sample data
 * removal deletes them with the rest. They all carry the video guest's name.
 */
async function claimRecordedRows(tx: DbTx, restaurantId: string) {
  for (const table of [
    salesOrdersTable,
    restaurantTableSessionsTable,
    invoicesTable
  ]) {
    await tx
      .update(table)
      .set({ isDemo: true })
      .where(
        and(
          eq(table.restaurantId, restaurantId),
          eq(table.customerName, GUEST.name),
          eq(table.isDemo, false)
        )
      )
  }
}

async function prepare(refreshData: boolean) {
  if (env.APP_ENV === 'production') {
    throw new Error(
      'The video setup refuses to run in production, so no real data changes.'
    )
  }

  const restaurant = await db.query.restaurantsTable.findFirst({
    where: eq(restaurantsTable.slug, RESTAURANT_SLUG),
    columns: { id: true }
  })
  const owner = restaurant
    ? await db.query.restaurantUsersTable.findFirst({
        where: and(
          eq(restaurantUsersTable.restaurantId, restaurant.id),
          eq(restaurantUsersTable.role, 'owner')
        ),
        columns: { userId: true }
      })
    : undefined
  const table = restaurant
    ? await db.query.restaurantTablesTable.findFirst({
        where: and(
          eq(restaurantTablesTable.restaurantId, restaurant.id),
          eq(restaurantTablesTable.name, TABLE_NAME)
        ),
        columns: { code: true }
      })
    : undefined
  if (!restaurant || !owner || !table) {
    throw new Error(
      `No ${RESTAURANT_SLUG} restaurant with an owner and ${TABLE_NAME} exists. Run bun run db:seed first.`
    )
  }

  if (refreshData) {
    await db.transaction(async tx => {
      await claimRecordedRows(tx, restaurant.id)
      await deleteDemoData(tx, restaurant.id)
      await generateDemoData(tx, {
        restaurantId: restaurant.id,
        actorUserId: owner.userId
      })
    })
  }

  const context = await auth.$context
  const session = await context.internalAdapter.createSession(owner.userId)
  const signature = await makeSignature(session.token, env.BETTER_AUTH_SECRET)
  return {
    restaurantId: restaurant.id,
    tableCode: table.code,
    cookie: {
      name: context.authCookies.sessionToken.name,
      value: encodeURIComponent(`${session.token}.${signature}`)
    }
  }
}

if (import.meta.main) {
  try {
    console.log(JSON.stringify(await prepare(process.argv.includes('--data'))))
    process.exit(0)
  } catch (err) {
    console.error('Error preparing the video data:', err)
    process.exit(1)
  }
}
