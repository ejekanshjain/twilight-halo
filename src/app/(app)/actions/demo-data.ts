'use server'

import { z } from 'zod'
import { db } from '~/db'
import { generateDemoData } from '~/lib/demo-data/generate'
import { deleteDemoData } from '~/lib/demo-data/remove'
import { assertRole } from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { stringValidation } from '~/lib/validations'

/**
 * Sample data is the owner's call alone: it writes orders, invoices, and
 * payments that everyone in the restaurant then sees on the dashboard.
 */
const demoDataSchema = z.object({ restaurantId: stringValidation })

export const generateDemoDataAction = authActionClient
  .inputSchema(demoDataSchema)
  .action(
    withWideEvent(
      'generateDemoDataAction',
      async ({ parsedInput: { restaurantId }, ctx: { user } }) => {
        await assertRole(restaurantId, user.id, ['owner'])

        return db.transaction(tx =>
          generateDemoData(tx, { restaurantId, actorUserId: user.id })
        )
      }
    )
  )

export const deleteDemoDataAction = authActionClient
  .inputSchema(demoDataSchema)
  .action(
    withWideEvent(
      'deleteDemoDataAction',
      async ({ parsedInput: { restaurantId }, ctx: { user } }) => {
        await assertRole(restaurantId, user.id, ['owner'])

        return db.transaction(tx => deleteDemoData(tx, restaurantId))
      }
    )
  )
