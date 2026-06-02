import { z } from 'zod'
import { stringValidation } from '~/lib/validations'

export const submitReviewSchema = z.object({
  orderId: stringValidation,
  rating: z.coerce.number().int().min(1).max(5),
  comment: z
    .string()
    .trim()
    .max(3000, 'Comment cannot exceed 3000 characters')
    .optional()
})

export type SubmitReviewInput = z.infer<typeof submitReviewSchema>
