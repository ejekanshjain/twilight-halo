'use server'

import { asc, eq } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~/db'
import { restaurantTablesTable, restaurantsTable } from '~/db/schema'
import { authActionClient } from '~/lib/safe-action'
import { upsertTableSchema } from './validation'

/**
 * Common action for creating or updating a restaurant table.
 */
export const upsertTableAction = authActionClient
  .inputSchema(upsertTableSchema)
  .action(async ({ parsedInput }) => {
    try {
      const { id, ...data } = parsedInput

      const slug =
        data.slug ||
        data.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/(^-|-$)/g, '')

      if (id) {
        const [updated] = await db
          .update(restaurantTablesTable)
          .set({
            ...data,
            slug
          })
          .where(eq(restaurantTablesTable.id, id))
          .returning()

        if (!updated) {
          throw new Error('Table not found or failed to update.')
        }
        return updated
      } else {
        const [inserted] = await db
          .insert(restaurantTablesTable)
          .values({
            ...data,
            slug
          })
          .returning()

        if (!inserted) {
          throw new Error('Failed to create table record.')
        }
        return inserted
      }
    } catch (err: any) {
      console.error('Failed to upsert table:', err)
      throw new Error(
        err.message || 'An unexpected error occurred while saving the table.'
      )
    }
  })

/**
 * Action for deleting a restaurant table.
 */
export const deleteTableAction = authActionClient
  .inputSchema(z.string())
  .action(async ({ parsedInput: id }) => {
    try {
      const [deleted] = await db
        .delete(restaurantTablesTable)
        .where(eq(restaurantTablesTable.id, id))
        .returning()

      if (!deleted) {
        throw new Error('Table not found or failed to delete.')
      }
      return deleted
    } catch (err: any) {
      console.error('Failed to delete table:', err)
      throw new Error(
        err.message || 'An unexpected error occurred while deleting the table.'
      )
    }
  })

/**
 * Fetches all tables for a specific restaurant.
 */
export const getTablesAction = authActionClient
  .inputSchema(z.string())
  .action(async ({ parsedInput: restaurantId }) => {
    try {
      const [tables, restaurant] = await Promise.all([
        db
          .select()
          .from(restaurantTablesTable)
          .where(eq(restaurantTablesTable.restaurantId, restaurantId))
          .orderBy(asc(restaurantTablesTable.name)),
        db.query.restaurantsTable.findFirst({
          where: eq(restaurantsTable.id, restaurantId),
          columns: {
            slug: true,
            name: true
          }
        })
      ])

      if (!restaurant) throw new Error('Restaurant not found')

      return { tables, restaurant }
    } catch (err) {
      console.error('Actions Error: getTablesAction', err)
      return { tables: [], restaurant: { slug: '', name: '' } }
    }
  })
