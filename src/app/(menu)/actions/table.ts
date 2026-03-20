/**
 * @fileoverview Server actions for restaurant table retrieval.
 *
 * Provides cached query to fetch restaurant table information by slug.
 * Used for validating table access in QR menu ordering flow.
 *
 * @module app/(menu)/actions/table
 */

'use server'

import { and, eq } from 'drizzle-orm'
import { cache } from 'react'
import { z } from 'zod'
import { db } from '~/db'
import { restaurantTablesTable } from '~/db/schema'
import { actionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'

/**
 * Fetches restaurant table information by slug.
 *
 * Only returns active tables. Used to validate table access in menu pages.
 * Results cached per request.
 *
 * @param {Object} input - Action input
 * @param {string} input.restaurantId - Restaurant ID
 * @param {string} input.slug - Table URL slug
 * @returns Table object if found and active, null otherwise
 */
const getTable = actionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      slug: stringValidation
    })
  )
  .action(async ({ parsedInput: { restaurantId, slug } }) => {
    try {
      return await db.query.restaurantTablesTable.findFirst({
        where: and(
          eq(restaurantTablesTable.restaurantId, restaurantId),
          eq(restaurantTablesTable.slug, slug),
          eq(restaurantTablesTable.isActive, true)
        )
      })
    } catch (err) {
      console.error('Actions Error: getTable', err)
      return null
    }
  })

export const getTableCached = cache(getTable)
