'use server'

import { eq } from 'drizzle-orm'
import { db } from '~/db'
import { guestSessionsTable } from '~/db/schema'
import { actionClient, withWideEvent } from '~/lib/safe-action'
import { handleGuestSession } from './lib'

export const getGuestInfo = actionClient.action(
  withWideEvent('getGuestInfo', async () => {
    const guestSessionId = await handleGuestSession()
    if (!guestSessionId) return null
    const guestInfo = await db.query.guestSessionsTable.findFirst({
      where: eq(guestSessionsTable.id, guestSessionId),
      columns: {
        name: true,
        email: true,
        phone: true
      }
    })

    return guestInfo
  })
)
