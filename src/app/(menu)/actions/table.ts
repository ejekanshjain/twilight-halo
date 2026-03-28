'use server'

import { and, eq } from 'drizzle-orm'
import { cache } from 'react'
import { z } from 'zod'
import { db } from '~/db'
import { restaurantTablesTable } from '~/db/schema'
import { actionClient } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'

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
