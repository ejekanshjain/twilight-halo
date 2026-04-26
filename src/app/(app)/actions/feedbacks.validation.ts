import { z } from 'zod'

export const createFeedbackSchema = z.object({
  restaurantId: z.string().trim(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(1, 'Feedback is required').max(3000)
})

export type CreateFeedbackForm = z.infer<typeof createFeedbackSchema>
