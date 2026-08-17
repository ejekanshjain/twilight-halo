'use server'

import { assertStorageQuota } from '~/lib/plan-limits'
import { assertMember } from '~/lib/restaurant-access'
import { authActionClient, withWideEvent } from '~/lib/safe-action'
import { generateUploadUrl, isR2Configured } from '~/lib/storage'
import { generateUploadUrlSchema } from './uploads.validation'

export const generateUploadUrlAction = authActionClient
  .inputSchema(generateUploadUrlSchema)
  .action(
    withWideEvent(
      'generateUploadUrlAction',
      async ({ parsedInput, ctx: { user } }) => {
        await assertMember(parsedInput.restaurantId, user.id)

        if (!isR2Configured()) {
          return { mode: 'base64' as const }
        }

        await assertStorageQuota(parsedInput.restaurantId, parsedInput.size)

        const { uploadUrl, key } = await generateUploadUrl({
          filename: parsedInput.filename,
          mimeType: parsedInput.mimeType,
          size: parsedInput.size,
          uploadedBy: user.id,
          restaurantId: parsedInput.restaurantId
        })

        return { mode: 'r2' as const, uploadUrl, key }
      }
    )
  )
