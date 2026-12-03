'use server'

import { and, eq } from 'drizzle-orm'
import { cache } from 'react'
import { z } from 'zod'
import { db } from '~/db'
import { restaurantTablesTable } from '~/db/schema'
import { actionClient, withWideEvent } from '~/lib/safe-action'
import { stringValidation, tableCodeValidation } from '~/lib/validations'

const getTable = actionClient
  .inputSchema(
    z.object({
      restaurantId: stringValidation,
      code: tableCodeValidation
    })
  )
  .action(
    withWideEvent(
      'getTable',
      async ({ parsedInput: { restaurantId, code } }) => {
        return await db.query.restaurantTablesTable.findFirst({
          where: and(
            eq(restaurantTablesTable.restaurantId, restaurantId),
            eq(restaurantTablesTable.code, code),
            eq(restaurantTablesTable.isActive, true)
          )
        })
      }
    )
  )

export const getTableCached = cache(getTable)
