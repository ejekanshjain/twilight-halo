'use server'

import { eq } from 'drizzle-orm'
import { db } from '~/db'
import { guestSessionsTable } from '~/db/schema'
import { actionClient } from '~/lib/safe-action'
import { handleGuestSession } from './lib'

export const getGuestInfo = actionClient.action(async () => {
  try {
    const guestSessionId = await handleGuestSession()
    if (!guestSessionId) return null
    const guestInfo = await db.query.guestSessionsTable.findFirst({
      where: eq(guestSessionsTable.id, guestSessionId)
    })

    return guestInfo
  } catch (err) {
    console.error('Actions Error: getGuestInfo', err)
    return null
  }
})
