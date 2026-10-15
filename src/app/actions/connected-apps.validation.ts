import { z } from 'zod'
import { MAX_OAUTH_CLIENT_ID_LENGTH } from '~/lib/constants'
import { stringValidation } from '~/lib/validations'

export const aiToolConsentSchema = z.object({
  clientId: z.string().trim().min(1).max(MAX_OAUTH_CLIENT_ID_LENGTH)
})

export const disconnectAppSchema = z.object({
  consentId: stringValidation
})
