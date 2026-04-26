import { z } from 'zod'
import { stringValidation } from '~/lib/validations'

export const createFeedbackSchema = z.object({
  restaurantId: stringValidation,
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(1, 'Feedback is required').max(3000)
})
